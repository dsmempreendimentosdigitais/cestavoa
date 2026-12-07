import type { StoreAdapter } from '@cestavoa/adapters';
import type {
  MatchedItem,
  ParsedListItem,
  SplitCartLeg,
  SplitCartRecommendation,
  StoreComparisonResult,
  StoreConfig,
  StoreId,
} from '@cestavoa/shared';
import type { Repository } from '../lib/repository.js';

export interface SplitDependencies {
  stores: StoreComparisonResult[];
  items: ParsedListItem[];
  storeMap: Map<StoreId, StoreConfig>;
  adapterFactory: (store: StoreConfig) => StoreAdapter;
  repo: Repository;
  comparisonId: string;
  publicBaseUrl: string;
}

interface CandidatePair {
  storeA: StoreComparisonResult;
  storeB: StoreComparisonResult;
  itemsA: MatchedItem[];
  itemsB: MatchedItem[];
  coveredIds: Set<string>;
  itemsSubtotalCents: number;
  totalShippingCents: number;
  totalWithShippingCents: number;
}

/** Calcula a melhor combinação de compra dividida entre 2 mercados (sem chamadas extras à VTEX). */
export async function computeBestTwoStoreSplit(
  deps: SplitDependencies
): Promise<SplitCartRecommendation | null> {
  const available = deps.stores.filter((s) => s.matchedCount > 0);
  if (available.length < 2) return null;

  const bestSingle = deps.stores[0];
  let bestPair: CandidatePair | null = null;

  for (let i = 0; i < available.length; i += 1) {
    for (let j = i + 1; j < available.length; j += 1) {
      const storeA = available[i];
      const storeB = available[j];
      const itemsA: MatchedItem[] = [];
      const itemsB: MatchedItem[] = [];
      const coveredIds = new Set<string>();

      for (const item of deps.items) {
        const mA = storeA.matched.find((m) => m.item.id === item.id);
        const mB = storeB.matched.find((m) => m.item.id === item.id);
        const hasA = Boolean(mA?.selected);
        const hasB = Boolean(mB?.selected);
        if (!hasA && !hasB) continue;

        coveredIds.add(item.id);
        if (hasA && hasB) {
          if (mA!.lineTotalCents <= mB!.lineTotalCents) {
            itemsA.push(mA!);
          } else {
            itemsB.push(mB!);
          }
        } else if (hasA) {
          itemsA.push(mA!);
        } else {
          itemsB.push(mB!);
        }
      }

      if (itemsA.length === 0 || itemsB.length === 0) continue;

      const subA = itemsA.reduce((s, m) => s + m.lineTotalCents, 0);
      const subB = itemsB.reduce((s, m) => s + m.lineTotalCents, 0);
      const itemsSubtotalCents = subA + subB;
      const totalShippingCents = storeA.estimatedShippingCents + storeB.estimatedShippingCents;
      const totalWithShippingCents = itemsSubtotalCents + totalShippingCents;

      const candidate: CandidatePair = {
        storeA,
        storeB,
        itemsA,
        itemsB,
        coveredIds,
        itemsSubtotalCents,
        totalShippingCents,
        totalWithShippingCents,
      };

      if (
        !bestPair ||
        candidate.coveredIds.size > bestPair.coveredIds.size ||
        (candidate.coveredIds.size === bestPair.coveredIds.size &&
          candidate.totalWithShippingCents < bestPair.totalWithShippingCents)
      ) {
        bestPair = candidate;
      }
    }
  }

  if (!bestPair) return null;

  // Calcula o custo do 1º mercado único nos mesmos itens cobertos pela divisão (somando faltantes pelo próprio par)
  let bestSingleComparableCents = 0;
  for (const id of bestPair.coveredIds) {
    const mBest = bestSingle.matched.find((m) => m.item.id === id);
    if (mBest?.selected) {
      bestSingleComparableCents += mBest.lineTotalCents;
    } else {
      const mA = bestPair.itemsA.find((m) => m.item.id === id);
      const mB = bestPair.itemsB.find((m) => m.item.id === id);
      bestSingleComparableCents += mA?.lineTotalCents ?? mB?.lineTotalCents ?? 0;
    }
  }

  const savingsVsBestSingleCents = Math.max(
    0,
    bestSingleComparableCents - bestPair.itemsSubtotalCents
  );
  const netSavingsWithShippingCents =
    bestSingleComparableCents +
    bestSingle.estimatedShippingCents -
    bestPair.totalWithShippingCents;

  const buildLeg = async (
    store: StoreComparisonResult,
    entries: MatchedItem[]
  ): Promise<SplitCartLeg> => {
    const subtotalCents = entries.reduce((s, m) => s + m.lineTotalCents, 0);
    const cfg = deps.storeMap.get(store.storeId);
    const rawCartUrl = cfg
      ? deps.adapterFactory(cfg).cartLink(
          entries.map((m) => ({
            skuId: m.selected!.skuId,
            qty: m.cartQuantity ?? m.item.quantity,
            sellerId: m.selected!.sellerId,
          }))
        )
      : store.rawCartUrl;
    const link = await deps.repo.createCartLink(deps.comparisonId, store.storeId, rawCartUrl);
    return {
      storeId: store.storeId,
      storeName: store.storeName,
      itemCount: entries.length,
      subtotalCents,
      estimatedShippingCents: store.estimatedShippingCents,
      belowMinOrder: store.minOrderCents > 0 && subtotalCents < store.minOrderCents,
      minOrderCents: store.minOrderCents,
      shortCartUrl: `${deps.publicBaseUrl}/r/${link.code}`,
      rawCartUrl,
      itemNames: entries.map((m) => m.item.rawText),
    };
  };

  const legA = await buildLeg(bestPair.storeA, bestPair.itemsA);
  const legB = await buildLeg(bestPair.storeB, bestPair.itemsB);
  const coveredCount = bestPair.coveredIds.size;

  return {
    legs: [legA, legB],
    coveredCount,
    totalItems: deps.items.length,
    itemsSubtotalCents: bestPair.itemsSubtotalCents,
    totalShippingCents: bestPair.totalShippingCents,
    totalWithShippingCents: bestPair.totalWithShippingCents,
    savingsVsBestSingleCents,
    netSavingsWithShippingCents,
    worthIt:
      netSavingsWithShippingCents >= 1000 ||
      (coveredCount > bestSingle.matchedCount && netSavingsWithShippingCents > 0),
  };
}
