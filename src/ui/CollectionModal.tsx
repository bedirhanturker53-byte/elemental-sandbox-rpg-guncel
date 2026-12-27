import { useEffect, useMemo, useState } from 'react';
import { assetRegistry } from '../assets/AssetRegistry';
import { eventBus } from '../core/EventBus';
import {
  COLLECTION_CATEGORIES,
  getAllPlayerTitles,
  getCollectionEntriesByCategory,
} from '../data/CollectionRegistry';
import {
  getItemById,
  getItemPickaxePower,
  getRarityColor,
  getRarityLabel,
} from '../data/ItemRegistry';
import type {
  CollectionCategoryId,
  CollectionSnapshot,
  InventorySnapshot,
  ItemData,
} from '../data/types';
import {
  buildMaskedItemHint,
  filterCodexEncyclopediaItems,
  getBossProgressionRank,
  getCodexIndex,
  resolveBestiaryEntryView,
  resolveCodexItemSources,
  resolveCodexUsedInRecipes,
  type BestiaryEntryView,
  type CodexEncyclopediaCategory,
  type CodexRecipeView,
  type CodexResolvedSource,
  type CodexTabId,
} from '../systems/codexLogic';
import {
  isDynamicQualityEligible,
  isPurityEligibleItem,
  isSocketableEquipment,
} from '../systems/itemQualityLogic';
import { RpgModalShell } from './components/RpgModalShell';

type MuseumSubTabId = CollectionCategoryId | 'titles';
type BestiaryFilter = 'all' | 'enemy' | 'boss';

interface CollectionModalProps {
  readonly collection: CollectionSnapshot;
  readonly inventory: InventorySnapshot;
  readonly initialTab?: CodexTabId;
  readonly initialItemId?: string | null;
  readonly onClose: () => void;
}

const CODEX_MAIN_TABS: readonly {
  readonly id: CodexTabId;
  readonly icon: string;
  readonly label: string;
  readonly shortLabel: string;
}[] = [
  { id: 'inspect', icon: '🔍', label: 'Malzeme İncele', shortLabel: 'İncele' },
  { id: 'encyclopedia', icon: '📖', label: 'Eşya & Tarifler', shortLabel: 'Eşyalar' },
  { id: 'bestiary', icon: '👾', label: 'Bestiary', shortLabel: 'Bestiary' },
  { id: 'museum', icon: '🌍', label: 'Biyomlar & Müze', shortLabel: 'Müze' },
];

const ENCYCLOPEDIA_CATEGORIES: readonly {
  readonly id: CodexEncyclopediaCategory;
  readonly label: string;
}[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'weapon_magic', label: 'Silah & Büyü' },
  { id: 'tool', label: 'Alet' },
  { id: 'armor', label: 'Zırh' },
  { id: 'accessory', label: 'Aksesuar' },
  { id: 'material_ore', label: 'Malzeme & Cevher' },
  { id: 'station', label: 'İstasyon' },
  { id: 'consumable', label: 'Tüketilebilir' },
];

interface OwnedItemQuickPick {
  readonly item: ItemData;
  readonly totalCount: number;
}

function PixelSpriteImg({
  iconKey,
  alt,
  size,
  masked = false,
}: {
  readonly iconKey: string | null;
  readonly alt: string;
  readonly size: number;
  readonly masked?: boolean;
}) {
  const url = iconKey ? assetRegistry.getIconDataUrl(iconKey) : null;
  if (!url) {
    return (
      <span className="font-mono text-sm font-black text-[#475569]" aria-hidden="true">
        ?
      </span>
    );
  }
  return (
    <img
      src={url}
      alt={masked ? 'Keşfedilmemiş' : alt}
      width={size}
      height={size}
      draggable={false}
      onError={(e) => {
        if (iconKey) {
          assetRegistry.handleIconImgError(iconKey, e.currentTarget);
        }
      }}
      style={{ imageRendering: 'pixelated', width: `${size}px`, height: `${size}px` }}
      className={`pixel-icon object-contain ${masked ? 'opacity-35 brightness-0' : ''}`}
    />
  );
}

function RecipeChainCard({
  view,
  onNavigateItem,
}: {
  readonly view: CodexRecipeView;
  readonly onNavigateItem: (itemId: string) => void;
}) {
  const outputItemDef = getItemById(view.outputItemId);
  const outputIsDynamic = isDynamicQualityEligible(outputItemDef);
  const outputBorder = view.outputMasked
    ? '#334155'
    : outputIsDynamic
      ? '#d4a94e'
      : getRarityColor(view.outputRarity);

  return (
    <div
      data-testid={`codex-recipe-${view.recipeId}`}
      data-masked={view.outputMasked ? 'true' : 'false'}
      className="border border-[#253653] bg-[#0d1629] p-2.5"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
        <span className="border border-[#3b4f73] bg-[#162440] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#fde68a]">
          ⚒ {view.stationLabel}
        </span>
        <span
          className={`font-mono text-[9.5px] font-bold ${
            view.isFullyRevealed
              ? 'text-[#6ee7b7]'
              : view.outputMasked
                ? 'text-[#94a3b8]'
                : 'text-[#93c5fd]'
          }`}
        >
          {view.isFullyRevealed
            ? '✓ Tarif Açık'
            : view.outputMasked
              ? 'Eksik Malzeme Keşfi'
              : 'Sonuç Biliniyor'}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {/* Ingredients */}
        {view.ingredients.map((ing, idx) => {
          const borderHex = ing.masked
            ? '#334155'
            : ing.isFocusItem
              ? '#f2b749'
              : getRarityColor(ing.rarity);
          const clickable = !ing.masked && Boolean(ing.navigableItemId);
          return (
            <div key={`${view.recipeId}-ing-${ing.itemId}-${idx}`} className="flex items-center gap-1">
              {idx > 0 && <span className="font-mono text-xs font-bold text-[#64748b]">+</span>}
              <button
                type="button"
                disabled={!clickable}
                data-testid={`codex-recipe-ing-${ing.itemId}`}
                data-masked={ing.masked ? 'true' : 'false'}
                onClick={() => {
                  if (clickable && ing.navigableItemId) {
                    onNavigateItem(ing.navigableItemId);
                  }
                }}
                style={{ borderColor: borderHex }}
                className={`flex items-center gap-1.5 border px-2 py-1 text-left transition-colors ${
                  clickable
                    ? 'cursor-pointer bg-[#14223d] hover:bg-[#1c2f52]'
                    : 'cursor-default bg-[#0a1120]'
                }`}
              >
                <div className="flex h-6 w-6 shrink-0 items-center justify-center bg-[#09101d]">
                  <PixelSpriteImg
                    iconKey={ing.iconKey}
                    alt={ing.displayName}
                    size={20}
                    masked={ing.masked}
                  />
                </div>
                <div className="min-w-0 leading-tight">
                  <div
                    className={`max-w-[130px] truncate text-[10.5px] font-bold ${
                      ing.masked
                        ? 'font-mono text-[#64748b]'
                        : ing.isFocusItem
                          ? 'text-[#fef08a]'
                          : 'text-[#e2e8f0]'
                    }`}
                  >
                    {ing.displayName}{' '}
                    <span className="font-mono text-[9.5px] text-[#94a3b8]">×{ing.count}</span>
                  </div>
                  {ing.masked && ing.hint && (
                    <div className="max-w-[140px] truncate text-[9px] text-[#94a3b8]">
                      İpucu: {ing.hint}
                    </div>
                  )}
                </div>
              </button>
            </div>
          );
        })}

        <span className="px-1 font-mono text-sm font-black text-[#f2b749]">→</span>

        {/* Output */}
        <button
          type="button"
          disabled={view.outputMasked}
          data-testid={`codex-recipe-output-${view.outputItemId}`}
          data-masked={view.outputMasked ? 'true' : 'false'}
          onClick={() => {
            if (!view.outputMasked) {
              onNavigateItem(view.outputItemId);
            }
          }}
          style={{ borderColor: outputBorder }}
          className={`flex items-center gap-2 border-2 px-2.5 py-1 text-left transition-colors ${
            view.outputMasked
              ? 'cursor-default bg-[#0a101e]'
              : 'cursor-pointer bg-[#18294a] hover:bg-[#223862]'
          }`}
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center bg-[#09101d]">
            <PixelSpriteImg
              iconKey={view.outputIconKey}
              alt={view.outputDisplayName}
              size={22}
              masked={view.outputMasked}
            />
          </div>
          <div className="min-w-0 leading-tight">
            <div
              className={`max-w-[165px] truncate text-[11px] font-extrabold ${
                view.outputMasked ? 'font-mono text-[#94a3b8]' : 'text-white'
              }`}
              style={
                view.outputMasked
                  ? undefined
                  : { color: outputIsDynamic ? '#fef3c7' : getRarityColor(view.outputRarity) }
              }
            >
              {view.outputDisplayName}
              {view.outputCount > 1 ? ` ×${view.outputCount}` : ''}
            </div>
            <div className="max-w-[180px] truncate text-[9px] text-[#9fb2cf]">
              {view.outputMasked ? view.outputHint : 'İncelemek için tıkla'}
            </div>
          </div>
        </button>
      </div>
    </div>
  );
}

function ItemCodexDetailPanel({
  item,
  discovered,
  sources,
  usedInRecipes,
  canGoBack,
  onGoBack,
  onNavigateItem,
  onNavigateBestiary,
}: {
  readonly item: ItemData;
  readonly discovered: boolean;
  readonly sources: readonly CodexResolvedSource[];
  readonly usedInRecipes: readonly CodexRecipeView[];
  readonly canGoBack: boolean;
  readonly onGoBack: () => void;
  readonly onNavigateItem: (itemId: string) => void;
  readonly onNavigateBestiary: (kind: 'enemy' | 'boss', id: string) => void;
}) {
  const index = getCodexIndex();
  const isDynamicQuality = isDynamicQualityEligible(item);
  const rarityColor = isDynamicQuality ? '#d4a94e' : getRarityColor(item.baseRarity);
  const titleColor = isDynamicQuality ? '#fef3c7' : rarityColor;
  const pickaxePower = getItemPickaxePower(item);
  const isQualityGear = isSocketableEquipment(item);
  const isPurityMat = isPurityEligibleItem(item);

  return (
    <div data-testid="codex-item-detail" data-item-id={item.id} className="space-y-3">
      {/* Header card */}
      <div className="rpg-subpanel p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <div
              className="rpg-slot flex h-14 w-14 shrink-0 items-center justify-center border-2"
              style={{ borderColor: discovered ? rarityColor : '#334155' }}
            >
              <PixelSpriteImg
                iconKey={item.iconKey}
                alt={item.name}
                size={40}
                masked={!discovered}
              />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3
                  data-testid="codex-selected-item-name"
                  className="text-sm font-extrabold"
                  style={{ color: discovered ? titleColor : '#94a3b8' }}
                >
                  {discovered ? item.name : '??? (Keşfedilmemiş Eşya)'}
                </h3>
                {isDynamicQuality ? (
                  <span
                    data-testid="codex-dynamic-quality-badge"
                    className={`border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                      discovered
                        ? 'border-[#d4a94e]/85 bg-[#2a210f] text-[#fde68a]'
                        : 'border-[#334155] bg-[#0b1324] text-[#94a3b8]'
                    }`}
                  >
                    ✦ Dinamik Kalite (Sıradan–Efsanevi)
                  </span>
                ) : (
                  <span
                    style={{ borderColor: discovered ? rarityColor : '#334155', color: discovered ? rarityColor : '#94a3b8' }}
                    className="border bg-[#0b1324] px-1.5 py-0.5 font-mono text-[9.5px] font-bold"
                  >
                    {getRarityLabel(item.baseRarity)}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs leading-snug text-[#cbd8eb]">
                {discovered
                  ? item.description
                  : `Keşif İpucu: ${buildMaskedItemHint(item.id, index)}`}
              </p>
              {discovered && (
                <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-[10px]">
                  {item.baseDamage && item.baseDamage > 0 && (
                    <span className="border border-[#7f1d1d] bg-[#2a0f14] px-1.5 py-0.5 text-[#fca5a5]">
                      ⚔ Hasar: {item.baseDamage}
                    </span>
                  )}
                  {item.stats?.defense && item.stats.defense > 0 && (
                    <span className="border border-[#1e3a8a] bg-[#0f1d3a] px-1.5 py-0.5 text-[#93c5fd]">
                      🛡 Savunma: +{item.stats.defense}
                    </span>
                  )}
                  {pickaxePower > 0 && (
                    <span className="border border-[#854d0e] bg-[#2c1f09] px-1.5 py-0.5 text-[#fde047]">
                      ⛏ Kazma: %{pickaxePower}
                    </span>
                  )}
                  {isQualityGear && (
                    <span className="border border-[#581c87] bg-[#22103c] px-1.5 py-0.5 text-[#e9d5ff]">
                      ✦ Kalite &amp; 0–4 Soket
                    </span>
                  )}
                  {isPurityMat && (
                    <span className="border border-[#0f766e] bg-[#0b2a2c] px-1.5 py-0.5 text-[#5eead4]">
                      ◈ 3 Kademe Saflık
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {canGoBack && (
            <button
              type="button"
              data-testid="codex-back-btn"
              onClick={onGoBack}
              className="rpg-btn shrink-0 cursor-pointer px-2.5 py-1 font-mono text-[11px] font-bold text-[#fde68a]"
            >
              ← Geri
            </button>
          )}
        </div>
      </div>

      {/* Section 1: Bununla Ne Yapılır? */}
      <section data-testid="codex-used-in-section" className="rpg-subpanel p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h4 className="font-mono text-xs font-extrabold uppercase tracking-wider text-[#fde68a]">
            ⚒ Bununla Ne Yapılır? ({usedInRecipes.length})
          </h4>
          <span className="text-[10px] text-[#8da3c4]">
            Keşfedilmemiş ortak malzemeler gizli kalır
          </span>
        </div>

        {!discovered ? (
          <p className="text-xs text-[#94a3b8]">
            Bu eşyayı envanterine kattığında tüm üretim zinciri ve tarif olasılıkları burada görünür.
          </p>
        ) : usedInRecipes.length === 0 ? (
          <p className="text-xs text-[#94a3b8]">
            Bu eşya doğrudan başka bir tarifte kullanılmaz (son ürün, ekipman veya tüketilebilir).
          </p>
        ) : (
          <div className="space-y-2">
            {usedInRecipes.map((view) => (
              <RecipeChainCard
                key={view.recipeId}
                view={view}
                onNavigateItem={onNavigateItem}
              />
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Nasıl Elde Edilir? */}
      <section data-testid="codex-sources-section" className="rpg-subpanel p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h4 className="font-mono text-xs font-extrabold uppercase tracking-wider text-[#7dd3fc]">
            🧭 Nasıl Elde Edilir? ({sources.length})
          </h4>
          <span className="text-[10px] text-[#8da3c4]">
            Bestiary kademesi arttıkça ganimet kaynakları açılır
          </span>
        </div>

        {sources.length === 0 ? (
          <p className="text-xs text-[#94a3b8]">
            Bu eşya özel görev, başlangıç paketi veya dünya keşfi aracılığıyla elde edilir.
          </p>
        ) : (
          <div className="space-y-2">
            {sources.map((src) => (
              <div
                key={src.key}
                data-testid={`codex-source-${src.kind}`}
                data-masked={src.masked ? 'true' : 'false'}
                className="border border-[#243652] bg-[#0c1527] p-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        style={{ borderColor: src.accentHex, color: src.accentHex }}
                        className="border bg-[#09111f] px-1.5 py-0.5 font-mono text-[9.5px] font-bold"
                      >
                        {src.badge}
                      </span>
                      <span className="text-xs font-bold text-[#f1f5f9]">{src.title}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#9fb2cf]">{src.detail}</p>
                  </div>

                  {src.jumpToBestiary && !src.masked && (
                    <button
                      type="button"
                      data-testid={`codex-jump-bestiary-${src.jumpToBestiary.id}`}
                      onClick={() =>
                        onNavigateBestiary(src.jumpToBestiary!.kind, src.jumpToBestiary!.id)
                      }
                      className="rpg-btn shrink-0 cursor-pointer px-2 py-1 font-mono text-[10px] font-bold text-[#fda4af]"
                    >
                      Bestiary →
                    </button>
                  )}

                  {src.jumpToItemId && (
                    <button
                      type="button"
                      onClick={() => onNavigateItem(src.jumpToItemId!)}
                      className="rpg-btn shrink-0 cursor-pointer px-2 py-1 font-mono text-[10px] font-bold text-[#86efac]"
                    >
                      Tohumu İncele →
                    </button>
                  )}
                </div>

                {src.recipeView && (
                  <div className="mt-2">
                    <RecipeChainCard
                      view={src.recipeView}
                      onNavigateItem={onNavigateItem}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function CollectionModal({
  collection,
  inventory,
  initialTab = 'inspect',
  initialItemId = null,
  onClose,
}: CollectionModalProps) {
  const codexIndex = useMemo(() => getCodexIndex(), []);

  const [activeMainTab, setActiveMainTab] = useState<CodexTabId>(initialTab);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(initialItemId);
  const [itemHistory, setItemHistory] = useState<string[]>([]);

  // Encyclopedia filters
  const [searchQuery, setSearchQuery] = useState('');
  const [encCategory, setEncCategory] = useState<CodexEncyclopediaCategory>('all');
  const [discoveredOnly, setDiscoveredOnly] = useState(false);

  // Bestiary state
  const [bestiaryFilter, setBestiaryFilter] = useState<BestiaryFilter>('all');
  const [selectedBestiaryKey, setSelectedBestiaryKey] = useState<string>('enemy:forest_slime');

  // Museum (legacy collection + titles) sub-tab state
  const [museumSubTab, setMuseumSubTab] = useState<MuseumSubTabId>('biome');
  const [selectedMuseumEntryId, setSelectedMuseumEntryId] = useState<string | null>(null);

  // Sync deep-link requests when CODEX_OPEN fires
  useEffect(() => {
    setActiveMainTab(initialTab);
    if (initialItemId) {
      setSelectedItemId(initialItemId);
      setItemHistory([]);
    }
  }, [initialTab, initialItemId]);

  const discoveredCollectionSet = useMemo(
    () => new Set<string>(collection.discoveredIds),
    [collection.discoveredIds]
  );

  // Combine persisted discoveredItemIds + currently held inventory/hotbar/equipment items
  const discoveredItemSet = useMemo(() => {
    const set = new Set<string>(collection.discoveredItemIds);
    for (const s of inventory.hotbar) {
      if (s) set.add(s.itemId);
    }
    for (const s of inventory.main) {
      if (s) set.add(s.itemId);
    }
    for (const s of Object.values(inventory.equipment)) {
      if (s) set.add(s.itemId);
    }
    return set;
  }, [collection.discoveredItemIds, inventory.hotbar, inventory.main, inventory.equipment]);

  // Unique quick-pick list from player's current Inventory + Hotbar + Equipment
  const ownedQuickPicks = useMemo<readonly OwnedItemQuickPick[]>(() => {
    const counts = new Map<string, number>();
    const addSlot = (itemId: string, count: number) => {
      counts.set(itemId, (counts.get(itemId) ?? 0) + count);
    };
    for (const s of inventory.hotbar) {
      if (s && s.count > 0) addSlot(s.itemId, s.count);
    }
    for (const s of inventory.main) {
      if (s && s.count > 0) addSlot(s.itemId, s.count);
    }
    for (const s of Object.values(inventory.equipment)) {
      if (s && s.count > 0) addSlot(s.itemId, s.count);
    }
    const list: OwnedItemQuickPick[] = [];
    for (const [itemId, totalCount] of counts) {
      const def = getItemById(itemId);
      if (def) {
        list.push({ item: def, totalCount });
      }
    }
    return list;
  }, [inventory.hotbar, inventory.main, inventory.equipment]);

  const activeInspectedItem = useMemo<ItemData | null>(() => {
    if (selectedItemId) {
      const found = getItemById(selectedItemId);
      if (found) return found;
    }
    if (ownedQuickPicks.length > 0) {
      return ownedQuickPicks[0].item;
    }
    return codexIndex.allItems[0] ?? null;
  }, [selectedItemId, ownedQuickPicks, codexIndex.allItems]);

  const navigateToItem = (nextItemId: string, switchToInspect = false) => {
    if (!getItemById(nextItemId)) {
      return;
    }
    const currentId = activeInspectedItem?.id ?? null;
    if (currentId && currentId !== nextItemId) {
      setItemHistory((prev) => [...prev.slice(-19), currentId]);
    }
    setSelectedItemId(nextItemId);
    if (switchToInspect) {
      setActiveMainTab('inspect');
    }
  };

  const handleGoBack = () => {
    setItemHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setSelectedItemId(last);
      return prev.slice(0, -1);
    });
  };

  const navigateToBestiary = (kind: 'enemy' | 'boss', id: string) => {
    setBestiaryFilter('all');
    setSelectedBestiaryKey(`${kind}:${id}`);
    setActiveMainTab('bestiary');
  };

  const inspectedSources = useMemo(() => {
    if (!activeInspectedItem) return [];
    return resolveCodexItemSources(
      activeInspectedItem.id,
      {
        discoveredItemIds: discoveredItemSet,
        discoveredCollectionIds: discoveredCollectionSet,
        enemyKillCounts: collection.enemyKillCounts,
      },
      codexIndex
    );
  }, [
    activeInspectedItem,
    discoveredItemSet,
    discoveredCollectionSet,
    collection.enemyKillCounts,
    codexIndex,
  ]);

  const inspectedUsedIn = useMemo(() => {
    if (!activeInspectedItem) return [];
    return resolveCodexUsedInRecipes(activeInspectedItem.id, discoveredItemSet, codexIndex);
  }, [activeInspectedItem, discoveredItemSet, codexIndex]);

  // Encyclopedia items
  const filteredEncyclopediaItems = useMemo(
    () =>
      filterCodexEncyclopediaItems(codexIndex.allItems, {
        category: encCategory,
        searchQuery,
        discoveredOnly,
        discoveredItemIds: discoveredItemSet,
      }),
    [codexIndex.allItems, encCategory, searchQuery, discoveredOnly, discoveredItemSet]
  );

  // Bestiary entries (24 enemies + 12 bosses)
  const bestiaryEntries = useMemo<readonly BestiaryEntryView[]>(() => {
    const list: BestiaryEntryView[] = [];
    if (bestiaryFilter === 'all' || bestiaryFilter === 'enemy') {
      for (const enemy of codexIndex.allEnemies) {
        list.push(
          resolveBestiaryEntryView(
            enemy,
            false,
            collection.enemyKillCounts[enemy.id] ?? 0,
            discoveredCollectionSet
          )
        );
      }
    }
    if (bestiaryFilter === 'all' || bestiaryFilter === 'boss') {
      for (const boss of codexIndex.allBosses) {
        list.push(
          resolveBestiaryEntryView(
            boss,
            true,
            collection.enemyKillCounts[boss.id] ?? 0,
            discoveredCollectionSet
          )
        );
      }
    }
    return list;
  }, [
    bestiaryFilter,
    codexIndex.allEnemies,
    codexIndex.allBosses,
    collection.enemyKillCounts,
    discoveredCollectionSet,
  ]);

  const selectedBestiaryEntry = useMemo(() => {
    const match = bestiaryEntries.find((e) => `${e.kind}:${e.id}` === selectedBestiaryKey);
    return match ?? bestiaryEntries[0] ?? null;
  }, [bestiaryEntries, selectedBestiaryKey]);

  const bestiaryUnlockedCount = useMemo(() => {
    let unlocked = 0;
    for (const enemy of codexIndex.allEnemies) {
      if ((collection.enemyKillCounts[enemy.id] ?? 0) > 0) unlocked += 1;
    }
    for (const boss of codexIndex.allBosses) {
      if ((collection.enemyKillCounts[boss.id] ?? 0) > 0) unlocked += 1;
    }
    return unlocked;
  }, [codexIndex.allEnemies, codexIndex.allBosses, collection.enemyKillCounts]);

  // Museum & Titles legacy data
  const unlockedTitleSet = useMemo(
    () => new Set<string>(collection.unlockedTitleIds),
    [collection.unlockedTitleIds]
  );
  const progressByCategory = useMemo(() => {
    const map = new Map<
      CollectionCategoryId,
      { readonly discoveredCount: number; readonly totalCount: number; readonly percent: number }
    >();
    for (const row of collection.byCategory) {
      map.set(row.categoryId, row);
    }
    return map;
  }, [collection.byCategory]);
  const allTitles = useMemo(() => getAllPlayerTitles(), []);
  const activeMuseumEntries = useMemo(
    () => (museumSubTab === 'titles' ? [] : getCollectionEntriesByCategory(museumSubTab)),
    [museumSubTab]
  );
  const activeMuseumMeta = useMemo(
    () => COLLECTION_CATEGORIES.find((c) => c.id === museumSubTab) ?? null,
    [museumSubTab]
  );
  const selectedMuseumEntry = useMemo(() => {
    if (museumSubTab === 'titles' || activeMuseumEntries.length === 0) return null;
    return (
      activeMuseumEntries.find((e) => e.id === selectedMuseumEntryId) ??
      activeMuseumEntries[0] ??
      null
    );
  }, [museumSubTab, activeMuseumEntries, selectedMuseumEntryId]);

  const handleEquipTitle = (titleId: string | null) => {
    eventBus.emit('UI_COMMAND', {
      type: 'COLLECTION_SET_TITLE',
      titleId,
    });
  };

  return (
    <RpgModalShell
      testId="collection-modal"
      closeBtnTestId="collection-close-btn"
      title="Kadim Kodeks Merkezi"
      subtitle="Aşamalı Tarif İnceleyici, Kaynak Zinciri, Kademeli Bestiary & Müze Ansiklopedisi"
      accentHex="#c084fc"
      icon={<span className="font-mono text-sm font-black text-[#f5d0fe]">K</span>}
      maxWidthClass="max-w-6xl"
      heightClass="h-[min(92dvh,680px)]"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
      onClose={onClose}
      headerRight={
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            data-testid="codex-discovered-items-badge"
            className="border border-[#38bdf8]/70 bg-[#0c233a] px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-[#bae6fd]"
          >
            📖 {discoveredItemSet.size}/{codexIndex.allItems.length} Eşya
          </span>
          <span
            data-testid="collection-overall-badge"
            className="border border-[#c084fc] bg-[#2a1242] px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-[#f5d0fe]"
          >
            Müze %{collection.overallPercent} ({collection.totalDiscovered}/{collection.totalEntries})
          </span>
          {collection.activeTitleName && (
            <span
              data-testid="collection-active-title-badge"
              style={{
                borderColor: collection.activeTitleColor ?? '#c084fc',
                color: collection.activeTitleColor ?? '#f5d0fe',
              }}
              className="hidden border bg-[#11192e] px-2 py-0.5 font-mono text-[10px] font-bold md:inline-block"
            >
              ✦ {collection.activeTitleName}
            </span>
          )}
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] text-[#9fb2cf]">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Bestiary:{' '}
              <strong className="text-[#fda4af]">
                {bestiaryUnlockedCount}/{codexIndex.allEnemies.length + codexIndex.allBosses.length}
              </strong>
            </span>
            <span>
              Müze Standı:{' '}
              <strong data-testid="codex-pedestal-status" className="text-[#fde68a]">
                {collection.pedestalCount === 0
                  ? '0 Kuruldu'
                  : `${collection.occupiedPedestalCount}/${collection.pedestalCount} Dolu`}
              </strong>
            </span>
            <span>
              Kadim Yankı:{' '}
              <strong className="text-[#e879f9]">{collection.defeatedEchoCount}/4</strong>
            </span>
          </div>
          <span className="text-[#7dd3fc]">Kısayol: K · Kapat: Esc</span>
        </div>
      }
    >
      {/* 4 Primary Codex Tabs */}
      <nav
        aria-label="Kadim Kodeks Sekmeleri"
        className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[#253553] bg-[#0e172a] px-3 py-2"
      >
        {CODEX_MAIN_TABS.map((tab) => {
          const active = activeMainTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`codex-tab-${tab.id}`}
              data-active={active ? 'true' : 'false'}
              onClick={() => setActiveMainTab(tab.id)}
              className={`cursor-pointer border px-2.5 py-1.5 font-mono text-[11px] font-extrabold transition-colors ${
                active
                  ? 'border-[#f2b749] bg-[#2b200e] text-[#fef08a]'
                  : 'border-[#2b3c5e] bg-[#142038] text-[#cbd8eb] hover:border-[#6482b3] hover:text-white'
              }`}
            >
              <span className="mr-1">{tab.icon}</span>
              <span className="hidden sm:inline">{tab.label}</span>
              <span className="sm:hidden">{tab.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* TAB 1: 🔍 Malzeme İncele ("Bununla Ne Yapılır?") */}
      {activeMainTab === 'inspect' && (
        <div
          data-testid="codex-view-inspect"
          className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto overflow-x-hidden p-3 lg:grid-cols-[290px_1fr] lg:overflow-hidden"
        >
          {/* Left: Quick-pick from current Inventory & Hotbar */}
          <aside className="rpg-subpanel flex min-h-0 flex-col p-2.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="font-mono text-[11px] font-extrabold uppercase tracking-wider text-[#fde68a]">
                🎒 Çantam &amp; Hotbar ({ownedQuickPicks.length})
              </h3>
              <span className="font-mono text-[9.5px] text-[#8da3c4]">Tıkla: İncele</span>
            </div>

            {ownedQuickPicks.length === 0 ? (
              <p className="p-2 text-xs text-[#94a3b8]">
                Çantanda eşya yok. Eşya &amp; Tarifler sekmesinden herhangi bir malzemeyi inceleyebilirsin.
              </p>
            ) : (
              <div className="rpg-scroll grid max-h-[200px] grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3 lg:max-h-none lg:flex-1 lg:grid-cols-2 lg:content-start">
                {ownedQuickPicks.map(({ item, totalCount }) => {
                  const selected = activeInspectedItem?.id === item.id;
                  const rarityColor = getRarityColor(item.baseRarity);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`codex-quickpick-${item.id}`}
                      data-selected={selected ? 'true' : 'false'}
                      onClick={() => navigateToItem(item.id, false)}
                      style={{ borderColor: selected ? '#f2b749' : rarityColor }}
                      className={`flex cursor-pointer items-center gap-1.5 border p-1.5 text-left transition-colors ${
                        selected ? 'bg-[#213358]' : 'bg-[#101a2f] hover:bg-[#182846]'
                      }`}
                    >
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center bg-[#09111f]">
                        <PixelSpriteImg iconKey={item.iconKey} alt={item.name} size={22} />
                      </div>
                      <div className="min-w-0 flex-1 leading-tight">
                        <div className="line-clamp-2 break-words text-[10.5px] font-bold leading-tight text-[#f1f5f9]">
                          {item.name}
                        </div>
                        <div className="font-mono text-[9px] text-[#94a3b8]">×{totalCount}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Right: Detailed Inspection View */}
          <div className="rpg-scroll min-h-0 overflow-y-auto overflow-x-hidden pr-1">
            {activeInspectedItem ? (
              <ItemCodexDetailPanel
                item={activeInspectedItem}
                discovered={discoveredItemSet.has(activeInspectedItem.id)}
                sources={inspectedSources}
                usedInRecipes={inspectedUsedIn}
                canGoBack={itemHistory.length > 0}
                onGoBack={handleGoBack}
                onNavigateItem={(id) => navigateToItem(id, false)}
                onNavigateBestiary={navigateToBestiary}
              />
            ) : (
              <div className="rpg-subpanel p-4 text-xs text-[#94a3b8]">
                İncelemek için soldan bir eşya seç.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: 📖 Eşya & Tarifler (Ansiklopedi) */}
      {activeMainTab === 'encyclopedia' && (
        <div
          data-testid="codex-view-encyclopedia"
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          {/* Search & Filters */}
          <div className="shrink-0 space-y-2 border-b border-[#22314d] bg-[#0b1220] px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                data-testid="codex-search-input"
                placeholder="Keşfedilen eşya ara..."
                className="min-w-[160px] flex-1 border border-[#2d3e61] bg-[#101a2f] px-2.5 py-1 text-xs text-[#f1f5f9] placeholder:text-[#64748b] focus:border-[#f2b749] focus:outline-none"
              />
              <button
                type="button"
                data-testid="codex-discovered-only-toggle"
                onClick={() => setDiscoveredOnly((v) => !v)}
                className={`cursor-pointer border px-2.5 py-1 font-mono text-[10.5px] font-bold transition-colors ${
                  discoveredOnly
                    ? 'border-[#22c55e] bg-[#0f291c] text-[#86efac]'
                    : 'border-[#2d3e61] bg-[#142038] text-[#cbd8eb] hover:border-[#6482b3]'
                }`}
              >
                {discoveredOnly ? '✓ Sadece Keşfedilenler' : 'İpuçlu Tümü'}
              </button>
              <span className="font-mono text-[10.5px] text-[#8da3c4]">
                {filteredEncyclopediaItems.length} sonuç
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {ENCYCLOPEDIA_CATEGORIES.map((cat) => {
                const active = encCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    data-testid={`codex-enc-cat-${cat.id}`}
                    onClick={() => setEncCategory(cat.id)}
                    className={`cursor-pointer border px-2 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                      active
                        ? 'border-[#f2b749] bg-[#2a2110] text-[#fef08a]'
                        : 'border-[#253553] bg-[#111c32] text-[#9fb2cf] hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Split List + Detail */}
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto overflow-x-hidden p-3 lg:grid-cols-[340px_1fr] lg:overflow-hidden">
            <div className="rpg-scroll grid max-h-[220px] grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3 lg:max-h-none lg:grid-cols-2 lg:content-start">
              {filteredEncyclopediaItems.map((item) => {
                const discovered = discoveredItemSet.has(item.id);
                const selected = activeInspectedItem?.id === item.id;
                const isDynamicQuality = isDynamicQualityEligible(item);
                const rarityColor = isDynamicQuality ? '#b89444' : getRarityColor(item.baseRarity);
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`codex-enc-item-${item.id}`}
                    data-discovered={discovered ? 'true' : 'false'}
                    onClick={() => navigateToItem(item.id, false)}
                    style={{
                      borderColor: selected ? '#f2b749' : discovered ? rarityColor : '#25334e',
                    }}
                    className={`flex cursor-pointer items-center gap-1.5 border p-1.5 text-left transition-colors ${
                      selected
                        ? 'bg-[#1e3154]'
                        : discovered
                          ? 'bg-[#131f36] hover:bg-[#1a2b4a]'
                          : 'bg-[#0a1120] hover:border-[#3b4f73]'
                    }`}
                  >
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center bg-[#080f1d]">
                      <PixelSpriteImg
                        iconKey={item.iconKey}
                        alt={item.name}
                        size={22}
                        masked={!discovered}
                      />
                    </div>
                    <div className="min-w-0 flex-1 leading-tight">
                      <div
                        className={`line-clamp-2 break-words text-[10.5px] font-bold leading-tight ${
                          discovered ? 'text-[#f1f5f9]' : 'font-mono text-[#64748b]'
                        }`}
                      >
                        {discovered ? item.name : '???'}
                      </div>
                      <div
                        className={`truncate text-[9px] ${
                          discovered && isDynamicQuality ? 'text-[#fde68a]' : 'text-[#8da3c4]'
                        }`}
                      >
                        {discovered
                          ? isDynamicQuality
                            ? '✦ Dinamik Kalite'
                            : getRarityLabel(item.baseRarity)
                          : buildMaskedItemHint(item.id, codexIndex)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="rpg-scroll min-h-0 overflow-y-auto overflow-x-hidden pr-1">
              {activeInspectedItem ? (
                <ItemCodexDetailPanel
                  item={activeInspectedItem}
                  discovered={discoveredItemSet.has(activeInspectedItem.id)}
                  sources={inspectedSources}
                  usedInRecipes={inspectedUsedIn}
                  canGoBack={itemHistory.length > 0}
                  onGoBack={handleGoBack}
                  onNavigateItem={(id) => navigateToItem(id, false)}
                  onNavigateBestiary={navigateToBestiary}
                />
              ) : (
                <div className="rpg-subpanel p-4 text-xs text-[#94a3b8]">
                  Detay görmek için bir eşya seç.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: 👾 Bestiary (Tiered 0 / 1 / 2) */}
      {activeMainTab === 'bestiary' && (
        <div
          data-testid="codex-view-bestiary"
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          {/* Sub-filter bar */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#22314d] bg-[#0b1220] px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `Tümü (${codexIndex.allEnemies.length + codexIndex.allBosses.length})` },
                  { id: 'enemy', label: `Yaratıklar (${codexIndex.allEnemies.length})` },
                  { id: 'boss', label: `Bosslar (${codexIndex.allBosses.length})` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`codex-bestiary-filter-${opt.id}`}
                  onClick={() => setBestiaryFilter(opt.id)}
                  className={`cursor-pointer border px-2.5 py-1 font-mono text-[10.5px] font-bold transition-colors ${
                    bestiaryFilter === opt.id
                      ? 'border-[#f2b749] bg-[#2a2110] text-[#fef08a]'
                      : 'border-[#253553] bg-[#131f36] text-[#cbd8eb] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="font-mono text-[10px] text-[#9fb2cf]">
              Kademe 1: 1 öldürme · Kademe 2 (Ganimet): 5 öldürme / 1 Boss
            </span>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto overflow-x-hidden p-3 lg:grid-cols-[350px_1fr] lg:overflow-hidden">
            {/* Creature Grid */}
            <div className="rpg-scroll grid max-h-[220px] grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:max-h-none lg:content-start">
              {bestiaryEntries.map((entry) => {
                const key = `${entry.kind}:${entry.id}`;
                const selected =
                  selectedBestiaryEntry !== null &&
                  `${selectedBestiaryEntry.kind}:${selectedBestiaryEntry.id}` === key;
                const borderHex = selected
                  ? '#f2b749'
                  : entry.tier === 2
                    ? '#22c55e'
                    : entry.tier === 1
                      ? entry.accentHex
                      : '#25334e';

                return (
                  <button
                    key={key}
                    type="button"
                    data-testid={`codex-bestiary-card-${entry.id}`}
                    data-tier={String(entry.tier)}
                    onClick={() => setSelectedBestiaryKey(key)}
                    style={{ borderColor: borderHex }}
                    className={`flex cursor-pointer items-center gap-2 border p-2 text-left transition-colors ${
                      selected
                        ? 'bg-[#1c2f52]'
                        : entry.tier > 0
                          ? 'bg-[#121e35] hover:bg-[#192947]'
                          : 'bg-[#0a101e] hover:border-[#3c4f75]'
                    }`}
                  >
                    <div
                      className={`rpg-slot flex shrink-0 items-center justify-center ${
                        entry.kind === 'boss' ? 'h-12 w-12' : 'h-11 w-11'
                      }`}
                    >
                      <PixelSpriteImg
                        iconKey={entry.spriteKey}
                        alt={entry.name}
                        size={entry.kind === 'boss' ? 42 : 34}
                        masked={!entry.showSprite}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-1">
                        <span
                          className={`line-clamp-2 break-words text-[11px] font-extrabold leading-tight ${
                            entry.showSprite ? 'text-[#f8fafc]' : 'font-mono text-[#64748b]'
                          }`}
                        >
                          {entry.kind === 'boss' ? `${getBossProgressionRank(entry.id)}. ` : ''}
                          {entry.showSprite ? entry.name : '???'}
                        </span>
                        <span
                          className={`shrink-0 font-mono text-[9px] font-bold ${
                            entry.tier === 2
                              ? 'text-[#4ade80]'
                              : entry.tier === 1
                                ? 'text-[#fde047]'
                                : 'text-[#64748b]'
                          }`}
                        >
                          {entry.tier === 2
                            ? '✦ K2'
                            : entry.tier === 1
                              ? `${entry.killCount}/${entry.requiredKillsForFull}`
                              : 'K0'}
                        </span>
                      </div>
                      <div className="mt-0.5 line-clamp-1 text-[9.5px] text-[#8da3c4]">
                        {entry.kind === 'boss'
                          ? '👑 Boss · '
                          : entry.isMiniBoss
                            ? '⚔ Mini-Boss · '
                            : ''}
                        {entry.showSprite || entry.isBiomeDiscovered
                          ? entry.biomeLabels.join(', ')
                          : 'Bilinmeyen Bölge'}
                      </div>
                      {/* Mini progress bar */}
                      <div className="mt-1 h-1 w-full bg-[#1a2742]">
                        <div
                          className="h-full transition-all"
                          style={{
                            width: `${entry.progressPercent}%`,
                            backgroundColor: entry.tier === 2 ? '#22c55e' : '#f59e0b',
                          }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Bestiary Detail */}
            <div className="rpg-scroll min-h-0 overflow-y-auto overflow-x-hidden pr-1">
              {selectedBestiaryEntry && (
                <div
                  data-testid="codex-bestiary-detail"
                  data-creature-id={selectedBestiaryEntry.id}
                  data-tier={String(selectedBestiaryEntry.tier)}
                  className="space-y-3"
                >
                  {/* Header + Large Pixel Art */}
                  <div className="rpg-subpanel flex flex-wrap items-center gap-3.5 p-3.5">
                    <div
                      className={`rpg-slot flex shrink-0 items-center justify-center border-2 ${
                        selectedBestiaryEntry.kind === 'boss' ? 'h-20 w-20' : 'h-16 w-16'
                      }`}
                      style={{
                        borderColor: selectedBestiaryEntry.showSprite
                          ? selectedBestiaryEntry.accentHex
                          : '#334155',
                      }}
                    >
                      <PixelSpriteImg
                        iconKey={selectedBestiaryEntry.spriteKey}
                        alt={selectedBestiaryEntry.name}
                        size={selectedBestiaryEntry.kind === 'boss' ? 64 : 48}
                        masked={!selectedBestiaryEntry.showSprite}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3
                          data-testid="codex-bestiary-detail-name"
                          className="text-base font-extrabold"
                          style={{
                            color: selectedBestiaryEntry.showSprite
                              ? selectedBestiaryEntry.accentHex
                              : '#94a3b8',
                          }}
                        >
                          {selectedBestiaryEntry.showSprite
                            ? selectedBestiaryEntry.name
                            : '??? (Keşfedilmemiş Yaratık)'}
                        </h3>
                        {selectedBestiaryEntry.isMiniBoss && (
                          <span
                            data-testid="codex-bestiary-miniboss-badge"
                            className="border border-[#c084fc] bg-[#2a1545] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#f3e8ff]"
                          >
                            ⚔ Zindan Mini-Bossu
                          </span>
                        )}
                        <span
                          className={`border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            selectedBestiaryEntry.tier === 2
                              ? 'border-[#22c55e] bg-[#0f291c] text-[#86efac]'
                              : selectedBestiaryEntry.tier === 1
                                ? 'border-[#f59e0b] bg-[#2e1f0a] text-[#fde68a]'
                                : 'border-[#334155] bg-[#0f172a] text-[#94a3b8]'
                          }`}
                        >
                          Kademe {selectedBestiaryEntry.tier}/2
                        </span>
                      </div>

                      {selectedBestiaryEntry.showSprite && selectedBestiaryEntry.title && (
                        <div className="text-xs italic text-[#cbd5e1]">
                          {selectedBestiaryEntry.title}
                        </div>
                      )}

                      <div className="mt-1.5 flex flex-wrap gap-2 font-mono text-[10px] text-[#9fb2cf]">
                        <span>
                          🌍{' '}
                          {selectedBestiaryEntry.showSprite || selectedBestiaryEntry.isBiomeDiscovered
                            ? selectedBestiaryEntry.biomeLabels.join(', ')
                            : 'Keşfedilmemiş Bölge'}
                        </span>
                        <span>· {selectedBestiaryEntry.layerLabels.join(', ')}</span>
                        <span>· {selectedBestiaryEntry.timeLabel}</span>
                      </div>

                      {/* Kill Progress Bar */}
                      <div className="mt-2">
                        <div className="mb-1 flex items-center justify-between font-mono text-[10px]">
                          <span className="text-[#9fb2cf]">
                            Öldürme Sayısı:{' '}
                            <strong className="text-white">{selectedBestiaryEntry.killCount}</strong>
                          </span>
                          <span className="text-[#fde68a]">
                            {selectedBestiaryEntry.tier >= 2
                              ? '✦ Tam Bestiary Kaydı Açık'
                              : selectedBestiaryEntry.kind === 'boss'
                                ? 'Tam kayıt için 1 kez yen'
                                : `Tam ganimet tablosu için 5 kez yen (${selectedBestiaryEntry.killCount}/5)`}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden border border-[#2d3e61] bg-[#0b1220]">
                          <div
                            className="h-full transition-all duration-300"
                            style={{
                              width: `${selectedBestiaryEntry.progressPercent}%`,
                              background:
                                selectedBestiaryEntry.tier >= 2
                                  ? 'linear-gradient(90deg, #16a34a, #4ade80)'
                                  : 'linear-gradient(90deg, #d97706, #fbbf24)',
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Stats + Elemental Affinities (Tier 1+) */}
                  <section className="rpg-subpanel p-3">
                    <h4 className="mb-2 font-mono text-xs font-extrabold uppercase tracking-wider text-[#93c5fd]">
                      ⚔ Savaş İstatistikleri &amp; Element Dengesi
                    </h4>
                    {selectedBestiaryEntry.showStats ? (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          <div className="border border-[#243652] bg-[#0b1324] px-2.5 py-1.5">
                            <div className="font-mono text-[9.5px] text-[#8da3c4]">CAN (HP)</div>
                            <div className="font-mono text-sm font-extrabold text-[#4ade80]">
                              {selectedBestiaryEntry.hp}
                            </div>
                          </div>
                          <div className="border border-[#243652] bg-[#0b1324] px-2.5 py-1.5">
                            <div className="font-mono text-[9.5px] text-[#8da3c4]">SALDIRI</div>
                            <div className="font-mono text-sm font-extrabold text-[#f87171]">
                              {selectedBestiaryEntry.attack}
                            </div>
                          </div>
                          <div className="border border-[#243652] bg-[#0b1324] px-2.5 py-1.5">
                            <div className="font-mono text-[9.5px] text-[#8da3c4]">SAVUNMA</div>
                            <div className="font-mono text-sm font-extrabold text-[#60a5fa]">
                              {selectedBestiaryEntry.defense}
                            </div>
                          </div>
                          <div className="border border-[#243652] bg-[#0b1324] px-2.5 py-1.5">
                            <div className="font-mono text-[9.5px] text-[#8da3c4]">TECRÜBE</div>
                            <div className="font-mono text-sm font-extrabold text-[#fde047]">
                              +{selectedBestiaryEntry.xpReward} XP
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2 text-[11px]">
                          {selectedBestiaryEntry.weaknesses.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 border border-[#7f1d1d] bg-[#240d12] px-2 py-1">
                              <span className="font-mono text-[10px] font-bold text-[#fca5a5]">
                                Zayıf:
                              </span>
                              {selectedBestiaryEntry.weaknesses.map((w) => (
                                <span
                                  key={w.elementId}
                                  style={{ color: w.colorHex }}
                                  className="font-mono text-[10px] font-extrabold"
                                >
                                  {w.name} (+%{w.percent})
                                </span>
                              ))}
                            </div>
                          )}
                          {selectedBestiaryEntry.resistances.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 border border-[#1e3a8a] bg-[#0d1c36] px-2 py-1">
                              <span className="font-mono text-[10px] font-bold text-[#93c5fd]">
                                Dirençli:
                              </span>
                              {selectedBestiaryEntry.resistances.map((r) => (
                                <span
                                  key={r.elementId}
                                  style={{ color: r.colorHex }}
                                  className="font-mono text-[10px] font-extrabold"
                                >
                                  {r.name} (-%{r.percent})
                                </span>
                              ))}
                            </div>
                          )}
                          {selectedBestiaryEntry.weaknesses.length === 0 &&
                            selectedBestiaryEntry.resistances.length === 0 && (
                              <span className="font-mono text-[10.5px] text-[#94a3b8]">
                                Element dengesi nötr (özel zayıflık veya direnç yok).
                              </span>
                            )}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[#94a3b8]">
                        Bu yaratığı ilk kez yendiğinde canlı piksel görünümü, savaş istatistikleri ve
                        element zayıflıkları açılır.
                      </p>
                    )}
                  </section>

                  {/* Loot Table (Tier 2 Unlocked, Clickable -> Item Codex) */}
                  <section data-testid="codex-bestiary-loot" className="rpg-subpanel p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-mono text-xs font-extrabold uppercase tracking-wider text-[#fde68a]">
                        💎 Ganimet Tablosu ({selectedBestiaryEntry.lootEntries.length})
                      </h4>
                      <span className="font-mono text-[10px] text-[#8da3c4]">
                        {selectedBestiaryEntry.showLoot
                          ? 'Eşyaya tıkla → Kodeks sayfasına git'
                          : selectedBestiaryEntry.kind === 'boss'
                            ? 'Kilitli (1 kez yen)'
                            : `Kilitli (${selectedBestiaryEntry.killCount}/5 öldürme)`}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {selectedBestiaryEntry.lootEntries.map((drop) => {
                        const rarityColor = getRarityColor(drop.rarity);
                        const isSig = Boolean(drop.isSignatureDrop);
                        return (
                          <button
                            key={drop.key}
                            type="button"
                            disabled={drop.masked}
                            data-testid={`codex-bestiary-drop-${drop.itemId}`}
                            data-masked={drop.masked ? 'true' : 'false'}
                            data-signature-drop={isSig ? 'true' : 'false'}
                            onClick={() => {
                              if (!drop.masked) {
                                navigateToItem(drop.itemId, true);
                              }
                            }}
                            style={{
                              borderColor: drop.masked
                                ? '#25334e'
                                : isSig
                                  ? '#facc15'
                                  : rarityColor,
                            }}
                            className={`flex items-center justify-between gap-2 border p-2 text-left transition-colors ${
                              drop.masked
                                ? 'cursor-default bg-[#0a1120]'
                                : isSig
                                  ? 'cursor-pointer bg-[#221933] hover:bg-[#2f2247]'
                                  : 'cursor-pointer bg-[#122038] hover:bg-[#1a2e50]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#080f1d]">
                                <PixelSpriteImg
                                  iconKey={drop.iconKey}
                                  alt={drop.displayName}
                                  size={24}
                                  masked={drop.masked}
                                />
                              </div>
                              <div className="min-w-0">
                                <div
                                  className={`line-clamp-2 break-words text-xs font-bold leading-tight ${
                                    drop.masked ? 'font-mono text-[#64748b]' : 'text-white'
                                  }`}
                                  style={drop.masked ? undefined : { color: rarityColor }}
                                >
                                  {drop.displayName}
                                </div>
                                <div className="font-mono text-[9.5px] text-[#94a3b8]">
                                  {drop.masked
                                    ? isSig
                                      ? '✦ Nadir ganimet kilitli'
                                      : 'Ganimet kilitli'
                                    : `${drop.countText}${
                                        isSig
                                          ? ' · ✦ Nadir Ganimet'
                                          : drop.eliteOnly
                                            ? ' · Elit'
                                            : ''
                                      }`}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 font-mono text-xs font-extrabold ${
                                drop.masked
                                  ? 'text-[#475569]'
                                  : isSig
                                    ? 'text-[#fef08a]'
                                    : 'text-[#fde047]'
                              }`}
                            >
                              {drop.masked ? '???' : (drop.chanceText ?? `%${drop.chancePercent}`)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: 🌍 Biyomlar & Müze (Preserves all existing Collection categories + Museum + Titles!) */}
      {activeMainTab === 'museum' && (
        <div
          data-testid="codex-view-museum"
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          {/* Overall Completion Bar */}
          <div className="shrink-0 border-b border-[#22314d] bg-[#0b1220] px-3 py-2 sm:px-4">
            <div className="h-2 w-full overflow-hidden border border-[#2d3e61] bg-[#141f35]">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${collection.overallPercent}%`,
                  background: 'linear-gradient(90deg, #9333ea 0%, #c084fc 50%, #f59e0b 100%)',
                }}
              />
            </div>
          </div>

          {/* Sub-Category Tabs + Titles */}
          <nav
            aria-label="Müze Koleksiyon Kategorileri"
            className="flex shrink-0 flex-wrap items-center gap-1 border-b border-[#253553] bg-[#101a2e] px-3 py-2"
          >
            {COLLECTION_CATEGORIES.map((cat) => {
              const prog = progressByCategory.get(cat.id);
              const active = museumSubTab === cat.id;
              const complete =
                prog && prog.totalCount > 0 && prog.discoveredCount >= prog.totalCount;
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`collection-tab-${cat.id}`}
                  data-active={active ? 'true' : 'false'}
                  onClick={() => {
                    setMuseumSubTab(cat.id);
                    setSelectedMuseumEntryId(null);
                  }}
                  className={`cursor-pointer border px-2 py-1 font-mono text-[10px] font-bold transition-colors ${
                    active
                      ? 'border-[#f2b749] bg-[#2a2110] text-[#fef08a]'
                      : complete
                        ? 'border-[#22c55e]/70 bg-[#0f291c] text-[#86efac] hover:border-[#4ade80]'
                        : 'border-[#2b3c5e] bg-[#142038] text-[#cbd8eb] hover:border-[#6482b3] hover:text-white'
                  }`}
                >
                  {cat.shortName}{' '}
                  <span className="text-[9px] opacity-85">
                    {prog?.discoveredCount ?? 0}/{prog?.totalCount ?? 0}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              data-testid="collection-tab-titles"
              data-active={museumSubTab === 'titles' ? 'true' : 'false'}
              onClick={() => setMuseumSubTab('titles')}
              className={`ml-auto cursor-pointer border px-2.5 py-1 font-mono text-[10px] font-extrabold transition-colors ${
                museumSubTab === 'titles'
                  ? 'border-[#e879f9] bg-[#3b0764] text-[#fae8ff]'
                  : 'border-[#7e22ce] bg-[#22103c] text-[#e9d5ff] hover:border-[#c084fc] hover:text-white'
              }`}
            >
              ✦ Unvanlar ({collection.unlockedTitleIds.length}/{allTitles.length})
            </button>
          </nav>

          {/* Museum Body */}
          <div className="rpg-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4">
            {museumSubTab === 'titles' ? (
              <div data-testid="collection-titles-view" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border border-[#3a2559] bg-[#17112b] px-3 py-2 text-xs text-[#d8b4fe]">
                  <span>
                    Unvanlar tamamen kozmetiktir. Açtığın unvanı HUD ve Envanter başlığında
                    sergileyebilirsin.
                  </span>
                  {collection.activeTitleId && (
                    <button
                      type="button"
                      data-testid="collection-unequip-title-btn"
                      onClick={() => handleEquipTitle(null)}
                      className="rpg-btn cursor-pointer px-2.5 py-1 font-mono text-[11px] font-bold"
                    >
                      Unvanı Kaldır
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {allTitles.map((title) => {
                    const unlocked = unlockedTitleSet.has(title.id);
                    const equipped = collection.activeTitleId === title.id;
                    return (
                      <div
                        key={title.id}
                        data-testid={`collection-title-card-${title.id}`}
                        data-unlocked={unlocked ? 'true' : 'false'}
                        data-equipped={equipped ? 'true' : 'false'}
                        style={{
                          borderColor: equipped
                            ? title.accentHex
                            : unlocked
                              ? '#4c3870'
                              : '#24314a',
                        }}
                        className={`flex items-center justify-between gap-3 border-2 p-3 ${
                          unlocked ? 'bg-[#141d34]' : 'bg-[#0d1424]/85 opacity-80'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="font-mono text-sm font-extrabold"
                              style={{ color: unlocked ? title.accentHex : '#64748b' }}
                            >
                              ✦ {title.name}
                            </span>
                            {equipped && (
                              <span className="border border-[#facc15] bg-[#332709] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#fef08a]">
                                AKTİF
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11.5px] text-[#cbd8eb]">{title.description}</p>
                          <div className="mt-1 font-mono text-[10px] text-[#94a3b8]">
                            Koşul: {title.requirementText}
                          </div>
                        </div>

                        <div className="shrink-0">
                          {equipped ? (
                            <button
                              type="button"
                              data-testid={`title-unequip-${title.id}`}
                              onClick={() => handleEquipTitle(null)}
                              className="rpg-btn cursor-pointer px-2.5 py-1.5 font-mono text-[11px] font-bold"
                            >
                              Çıkar
                            </button>
                          ) : unlocked ? (
                            <button
                              type="button"
                              data-testid={`title-equip-${title.id}`}
                              onClick={() => handleEquipTitle(title.id)}
                              className="cursor-pointer border border-[#c084fc] bg-[#3b0764] px-3 py-1.5 font-mono text-[11px] font-bold text-[#fae8ff] hover:border-[#f0abfc] hover:bg-[#581c87]"
                            >
                              Kuşan
                            </button>
                          ) : (
                            <span className="inline-block border border-[#334155] bg-[#0f172a] px-2.5 py-1 font-mono text-[10px] font-bold text-[#64748b]">
                              KİLİTLİ
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div data-testid={`collection-category-view-${museumSubTab}`} className="space-y-3">
                {activeMuseumMeta && (
                  <div className="rpg-subpanel flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <div>
                      <div className="text-sm font-bold text-[#f8fafc]">
                        {activeMuseumMeta.name}
                      </div>
                      <div className="text-[11px] text-[#9fb2cf]">
                        {activeMuseumMeta.description}
                      </div>
                    </div>
                    <div className="font-mono text-xs font-bold tabular-nums text-[#fde68a]">
                      %{progressByCategory.get(activeMuseumMeta.id)?.percent ?? 0} (
                      {progressByCategory.get(activeMuseumMeta.id)?.discoveredCount ?? 0}/
                      {progressByCategory.get(activeMuseumMeta.id)?.totalCount ?? 0})
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_260px]">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {activeMuseumEntries.map((entry) => {
                      const discovered = discoveredCollectionSet.has(entry.id);
                      const isSelected = selectedMuseumEntry?.id === entry.id;
                      const rarityColor = getRarityColor(entry.rarity);
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          data-testid={`collection-entry-${entry.id}`}
                          data-discovered={discovered ? 'true' : 'false'}
                          onClick={() => setSelectedMuseumEntryId(entry.id)}
                          style={{
                            borderColor: isSelected
                              ? '#f2b749'
                              : discovered
                                ? rarityColor
                                : '#25334e',
                          }}
                          className={`flex cursor-pointer items-center gap-2.5 border p-2.5 text-left transition-colors ${
                            isSelected
                              ? 'bg-[#1a2b4a]'
                              : discovered
                                ? 'bg-[#142038] hover:bg-[#192845]'
                                : 'bg-[#0b1222] hover:border-[#3c4f75]'
                          }`}
                        >
                          <div
                            className={`rpg-slot flex shrink-0 items-center justify-center ${
                              museumSubTab === 'boss'
                                ? 'h-14 w-14'
                                : museumSubTab === 'enemy'
                                  ? 'h-12 w-12'
                                  : 'h-10 w-10'
                            }`}
                          >
                            <PixelSpriteImg
                              iconKey={entry.iconKey}
                              alt={entry.name}
                              size={museumSubTab === 'boss' ? 48 : museumSubTab === 'enemy' ? 40 : 32}
                              masked={!discovered}
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-1.5">
                              <span
                                className={`line-clamp-2 break-words text-xs font-bold leading-tight ${
                                  discovered ? 'text-[#f8fafc]' : 'font-mono text-[#64748b]'
                                }`}
                              >
                                {discovered ? entry.name : '???'}
                              </span>
                              {discovered && (
                                <span
                                  style={{ color: rarityColor }}
                                  className="shrink-0 font-mono text-[9.5px] font-bold"
                                >
                                  {getRarityLabel(entry.rarity)}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-[10.5px] text-[#94a3b8]">
                              {discovered ? 'Keşfedildi · Detay için seç' : entry.hint}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {selectedMuseumEntry && (() => {
                    const discovered = discoveredCollectionSet.has(selectedMuseumEntry.id);
                    const rarityColor = getRarityColor(selectedMuseumEntry.rarity);
                    return (
                      <aside
                        data-testid="collection-selected-detail"
                        className="rpg-subpanel flex h-fit flex-col gap-3 p-3.5"
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`rpg-slot flex shrink-0 items-center justify-center border-2 ${
                              museumSubTab === 'boss'
                                ? 'h-20 w-20'
                                : museumSubTab === 'enemy'
                                  ? 'h-16 w-16'
                                  : 'h-14 w-14'
                            }`}
                            style={{ borderColor: discovered ? rarityColor : '#334666' }}
                          >
                            <PixelSpriteImg
                              iconKey={selectedMuseumEntry.iconKey}
                              alt={selectedMuseumEntry.name}
                              size={museumSubTab === 'boss' ? 64 : museumSubTab === 'enemy' ? 52 : 40}
                              masked={!discovered}
                            />
                          </div>
                          <div className="min-w-0">
                            <div
                              className="truncate text-sm font-extrabold"
                              style={{ color: discovered ? rarityColor : '#94a3b8' }}
                            >
                              {discovered ? selectedMuseumEntry.name : 'Keşfedilmemiş Kayıt'}
                            </div>
                            <div className="mt-0.5 font-mono text-[10px] text-[#8da3c4]">
                              {activeMuseumMeta?.shortName ?? selectedMuseumEntry.category} ·{' '}
                              {getRarityLabel(selectedMuseumEntry.rarity)}
                            </div>
                          </div>
                        </div>

                        <div className="border-t border-[#24344f] pt-2.5 text-xs leading-relaxed text-[#cbd8eb]">
                          {discovered ? (
                            <p>
                              Bu kayıt kalıcı olarak Müze ansiklopedine işlendi. Kategori tamamlama
                              yüzdesine ve Müze koleksiyon unvanlarına katkı sağlar.
                            </p>
                          ) : (
                            <p className="text-[#9fb2cf]">
                              <strong className="text-[#fde68a]">Keşif İpucu:</strong>{' '}
                              {selectedMuseumEntry.hint}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between border-t border-[#24344f] pt-2 font-mono text-[10px]">
                          <span className="text-[#8da3c4]">Durum</span>
                          <span
                            className={
                              discovered ? 'font-bold text-[#6ee7b7]' : 'font-bold text-[#94a3b8]'
                            }
                          >
                            {discovered ? '✓ KEŞFEDİLDİ' : 'KİLİTLİ'}
                          </span>
                        </div>
                      </aside>
                    );
                  })()}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </RpgModalShell>
  );
}
