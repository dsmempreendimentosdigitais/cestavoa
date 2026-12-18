import { randomUUID } from 'node:crypto';
import {
  enrichCandidateMetrics,
  VtexAdapter,
  type CartItemInput,
  type SimulatedSkuResult,
  type StoreAdapter,
} from '@cestavoa/adapters';
import { computeCartQuantity, normalizeText, pickBest } from '@cestavoa/matching';
import { getFallbackSearchQueries, parseShoppingList } from '@cestavoa/parser';
import type {
  ComparisonResponse,
  MatchedItem,
  ParsedListItem,
  ProductCandidate,
  StoreComparisonResult,
  StoreConfig,
  StoreId,
} from '@cestavoa/shared';
import type { CacheStore } from '../lib/cache.js';
import type { Repository } from '../lib/repository.js';
import { computeBestTwoStoreSplit } from './split.js';

export type AdapterFactory = (store: StoreConfig) => StoreAdapter;

export interface CompareProgressEvent {
  completedSteps: number;
  totalSteps: number;
  percent: number;
  storeId: StoreId;
  storeName: string;
  storeDone: number;
  storeTotal: number;
  phase: 'searching' | 'simulating' | 'done';
  currentItem?: string;
}

export interface CompareDependencies {
  repo: Repository;
  cache: CacheStore;
  adapterFactory?: AdapterFactory;
  publicBaseUrl?: string;
  delayMs?: number;
  concurrencyPerStore?: number;
  onProgress?: (ev: CompareProgressEvent) => void;
}

export interface CompareInput {
  rawText?: string;
  items?: ParsedListItem[];
  cep: string;
  userId?: string;
  brandOverrides?: Record<string, string>;
  bypassCache?: boolean;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const defaultAdapterFactory: AdapterFactory = (store) => VtexAdapter.fromStoreConfig(store);

function buildRawCartUrl(adapter: StoreAdapter, matched: MatchedItem[]): string {
  const cartItems = matched
    .filter((m) => m.selected !== null)
    .map((m) => ({
      skuId: m.selected!.skuId,
      qty: m.cartQuantity ?? m.item.quantity,
      sellerId: m.selected!.sellerId,
    }));
  return adapter.cartLink(cartItems);
}

interface SavingsSummary {
  cheapestStoreId: StoreId | null;
  savingsCents: number;
  comparedAgainstStoreName: string | null;
  savingsPercent: number;
  savingsBasis: 'full' | 'common_items';
  commonItemsCount: number;
}

function computeSavings(results: StoreComparisonResult[]): SavingsSummary {
  const best = results[0] ?? null;
  if (!best || best.matchedCount === 0) {
    return {
      cheapestStoreId: best?.storeId ?? null,
      savingsCents: 0,
      comparedAgainstStoreName: null,
      savingsPercent: 0,
      savingsBasis: 'full',
      commonItemsCount: 0,
    };
  }

  const comparablePeers = results.filter((r) => r.matchedCount === best.matchedCount);
  for (const r of results) {
    r.sameCoverage = r.matchedCount === best.matchedCount;
  }

  // Caso 1: 2+ lojas com mesma cobertura máxima
  if (comparablePeers.length >= 2) {
    const priciest = comparablePeers[comparablePeers.length - 1];
    const savingsCents = Math.max(0, priciest.totalCents - best.totalCents);
    const savingsPercent =
      priciest.totalCents > 0 ? Math.round((savingsCents / priciest.totalCents) * 100) : 0;
    return {
      cheapestStoreId: best.storeId,
      savingsCents,
      comparedAgainstStoreName: priciest.storeName,
      savingsPercent,
      savingsBasis: 'full',
      commonItemsCount: best.matchedCount,
    };
  }

  // Caso 2: cobertura parcial entre lojas (ex.: 6/6 vs 5/6) — compara nos itens em comum
  const runnerUp = results.find((r) => r.storeId !== best.storeId && r.matchedCount > 0);
  if (!runnerUp) {
    return {
      cheapestStoreId: best.storeId,
      savingsCents: 0,
      comparedAgainstStoreName: null,
      savingsPercent: 0,
      savingsBasis: 'full',
      commonItemsCount: best.matchedCount,
    };
  }

  const bestMatchedIds = new Set(
    best.matched.filter((m) => m.selected !== null).map((m) => m.item.id)
  );
  const sharedIds = runnerUp.matched
    .filter((m) => m.selected !== null && bestMatchedIds.has(m.item.id))
    .map((m) => m.item.id);

  if (sharedIds.length === 0) {
    return {
      cheapestStoreId: best.storeId,
      savingsCents: 0,
      comparedAgainstStoreName: null,
      savingsPercent: 0,
      savingsBasis: 'common_items',
      commonItemsCount: 0,
    };
  }

  const sharedTotals = results
    .map((store) => {
      const matchedAllShared = sharedIds.every((id) =>
        store.matched.some((m) => m.item.id === id && m.selected !== null)
      );
      if (!matchedAllShared) return null;
      const sum = sharedIds.reduce((acc, id) => {
        const entry = store.matched.find((m) => m.item.id === id);
        return acc + (entry?.lineTotalCents ?? 0);
      }, 0);
      return { store, sum };
    })
    .filter((x): x is { store: StoreComparisonResult; sum: number } => x !== null)
    .sort((a, b) => a.sum - b.sum);

  if (sharedTotals.length < 2) {
    return {
      cheapestStoreId: best.storeId,
      savingsCents: 0,
      comparedAgainstStoreName: null,
      savingsPercent: 0,
      savingsBasis: 'common_items',
      commonItemsCount: sharedIds.length,
    };
  }

  const cheapestShared = sharedTotals[0];
  const priciestShared = sharedTotals[sharedTotals.length - 1];
  const savingsCents = Math.max(0, priciestShared.sum - cheapestShared.sum);
  const savingsPercent =
    priciestShared.sum > 0 ? Math.round((savingsCents / priciestShared.sum) * 100) : 0;

  return {
    cheapestStoreId: cheapestShared.store.storeId,
    savingsCents,
    comparedAgainstStoreName: priciestShared.store.storeName,
    savingsPercent,
    savingsBasis: 'common_items',
    commonItemsCount: sharedIds.length,
  };
}

function stripTrailingSize(query: string): string {
  return query
    .replace(/\s+\d+(?:[.,]\d+)?\s*(?:kg|g|gr|gramas|l|ml|litros)\b/i, '')
    .trim();
}

/** Preenche estimativa de itens faltantes usando o menor preço dos concorrentes (para comparação justa). */
function enrichMissingEstimates(
  results: StoreComparisonResult[],
  items: ParsedListItem[]
): void {
  const minItemMap = new Map<string, { storeName: string; price: number }>();
  for (const item of items) {
    let best: { storeName: string; price: number } | null = null;
    for (const store of results) {
      const entry = store.matched.find((m) => m.item.id === item.id);
      if (entry?.selected && (!best || entry.lineTotalCents < best.price)) {
        best = { storeName: store.storeName, price: entry.lineTotalCents };
      }
    }
    if (best) minItemMap.set(item.id, best);
  }

  for (const store of results) {
    let missingEstimatedCents = 0;
    const providerCounts = new Map<string, number>();

    for (const missingItem of store.missing) {
      const fallback = minItemMap.get(missingItem.id);
      if (fallback) {
        missingEstimatedCents += fallback.price;
        providerCounts.set(
          fallback.storeName,
          (providerCounts.get(fallback.storeName) ?? 0) + 1
        );
      }
    }

    let topFallbackStore: string | null = null;
    let topCount = 0;
    for (const [name, count] of providerCounts.entries()) {
      if (count > topCount) {
        topCount = count;
        topFallbackStore = name;
      }
    }

    store.missingEstimatedCents = missingEstimatedCents;
    store.missingFallbackStoreName = topFallbackStore;
    store.estimatedFullCents = store.totalCents + missingEstimatedCents;
  }
}

/** Ordena mercados considerando custo estimado da cesta completa para alta cobertura (>=80%). */
function sortStoreResults(results: StoreComparisonResult[], items: ParsedListItem[]): void {
  const maxMatched = Math.max(0, ...results.map((r) => r.matchedCount));
  const minHighCoverage =
    items.length >= 3 ? Math.max(1, Math.ceil(maxMatched * 0.8)) : maxMatched;

  const minItemPriceMap = new Map<string, number>();
  for (const item of items) {
    let minPrice = Infinity;
    for (const store of results) {
      const entry = store.matched.find((m) => m.item.id === item.id);
      if (entry?.selected && entry.lineTotalCents < minPrice) {
        minPrice = entry.lineTotalCents;
      }
    }
    if (Number.isFinite(minPrice)) {
      minItemPriceMap.set(item.id, minPrice);
    }
  }

  const estimatedFullMap = new Map<StoreId, number>();
  for (const store of results) {
    const missingPenalty = store.missing.reduce(
      (sum, item) => sum + (minItemPriceMap.get(item.id) ?? 0),
      0
    );
    estimatedFullMap.set(store.storeId, store.totalCents + missingPenalty);
  }

  results.sort((a, b) => {
    if ((a.matchedCount === 0) !== (b.matchedCount === 0)) {
      return a.matchedCount === 0 ? 1 : -1;
    }

    const aHigh = a.matchedCount >= minHighCoverage;
    const bHigh = b.matchedCount >= minHighCoverage;
    if (aHigh !== bHigh) {
      return aHigh ? -1 : 1;
    }

    if (aHigh && bHigh) {
      const estA = estimatedFullMap.get(a.storeId) ?? a.totalCents;
      const estB = estimatedFullMap.get(b.storeId) ?? b.totalCents;
      if (estA !== estB) return estA - estB;
      if (b.matchedCount !== a.matchedCount) return b.matchedCount - a.matchedCount;
      return a.totalCents - b.totalCents;
    }

    if (b.matchedCount !== a.matchedCount) return b.matchedCount - a.matchedCount;
    return a.totalCents - b.totalCents;
  });
}

/** Compara uma lista de compras entre os mercados ativos de BH e gera links curtos de carrinho. */
export async function compareShoppingList(
  input: CompareInput,
  deps: CompareDependencies
): Promise<ComparisonResponse> {
  const cleanCep = input.cep.replace(/\D/g, '');
  if (cleanCep.length !== 8) {
    throw new Error('CEP inválido: informe exatamente 8 dígitos.');
  }

  const parsedItems =
    input.items && input.items.length > 0
      ? input.items
      : parseShoppingList(input.rawText ?? '');

  if (parsedItems.length === 0) {
    throw new Error('A lista está vazia. Envie pelo menos 1 item.');
  }

  const rawText = input.rawText ?? parsedItems.map((i) => i.rawText).join('\n');
  const stores = (await deps.repo.getActiveStores()).filter((s) => s.platform === 'vtex');
  const savedPrefs = input.userId ? await deps.repo.getBrandPrefs(input.userId) : {};
  const mergedPrefs = { ...savedPrefs, ...(input.brandOverrides ?? {}) };

  const adapterFactory = deps.adapterFactory ?? defaultAdapterFactory;
  const publicBase = (deps.publicBaseUrl ?? process.env.PUBLIC_BASE_URL ?? 'http://localhost:3001').replace(
    /\/$/,
    ''
  );
  const delayMs = deps.delayMs ?? 60;
  const concurrencyPerStore = Math.max(1, deps.concurrencyPerStore ?? 4);
  const comparisonId = randomUUID();
  const quotedAt = new Date().toISOString();

  const totalSteps = Math.max(1, stores.length * (parsedItems.length + 1));
  let completedSteps = 0;

  const emitProgress = (
    store: StoreConfig,
    storeDone: number,
    phase: CompareProgressEvent['phase'],
    currentItem?: string
  ) => {
    if (!deps.onProgress) return;
    const percent = Math.min(100, Math.round((completedSteps / totalSteps) * 100));
    deps.onProgress({
      completedSteps,
      totalSteps,
      percent,
      storeId: store.id,
      storeName: store.name,
      storeDone,
      storeTotal: parsedItems.length,
      phase,
      currentItem,
    });
  };

  const processStore = async (store: StoreConfig): Promise<StoreComparisonResult> => {
    const adapter = adapterFactory(store);
    const regionCacheKey = `r:${store.id}:${cleanCep}`;
    let regionId = await deps.cache.get<string | null>(regionCacheKey);
    if (regionId === null) {
      regionId = await adapter.getRegionId(cleanCep).catch(() => null);
      if (regionId) {
        await deps.cache.set(regionCacheKey, regionId);
      }
    }

    const matched: MatchedItem[] = new Array(parsedItems.length);
    let nextIndex = 0;
    let storeDone = 0;

    const worker = async () => {
      while (true) {
        const i = nextIndex;
        nextIndex += 1;
        if (i >= parsedItems.length) return;

        const item = parsedItems[i];
        const preferredBrand =
          mergedPrefs[item.rawText.toLowerCase()] ??
          mergedPrefs[item.searchQuery.toLowerCase()] ??
          mergedPrefs[item.id];

        const searchWithCache = async (q: string): Promise<ProductCandidate[]> => {
          const searchCacheKey = `s:v4:${store.id}:${regionId ?? cleanCep}:${normalizeText(q)}`;
          let found = !input.bypassCache
            ? await deps.cache.get<ProductCandidate[]>(searchCacheKey)
            : null;

          if (!found) {
            found = await adapter.search(q, regionId, 45).catch(() => []);
            if (found.length === 0 && item.requestedSize) {
              const baseQuery = stripTrailingSize(q);
              if (baseQuery && baseQuery !== q) {
                if (delayMs > 0) await sleep(delayMs);
                found = await adapter.search(baseQuery, regionId, 45).catch(() => []);
              }
            }
            if (found.length > 0) {
              await deps.cache.set(searchCacheKey, found);
            }
            if (delayMs > 0) {
              await sleep(delayMs);
            }
          }
          return found;
        };

        let candidates = await searchWithCache(item.searchQuery);
        let decision = pickBest(
          item.searchQuery,
          candidates,
          preferredBrand,
          item.requestedSize
        );

        // Se a 1ª busca não encontrou match seguro, tenta até 2 sinônimos PT-BR
        if (!decision.selected) {
          const fallbacks = getFallbackSearchQueries(item.searchQuery).slice(0, 2);
          for (const altQuery of fallbacks) {
            const altCandidates = await searchWithCache(altQuery);
            if (altCandidates.length === 0) continue;
            const altDecision = pickBest(
              altQuery,
              altCandidates,
              preferredBrand,
              item.requestedSize
            );
            if (altDecision.selected) {
              decision = altDecision;
              break;
            }
            if (decision.suggestions.length === 0 && altDecision.suggestions.length > 0) {
              decision = { ...decision, suggestions: altDecision.suggestions };
            }
          }
        }

        const cartQuantity = decision.selected
          ? computeCartQuantity(item, decision.selected)
          : item.quantity;

        const lineTotalCents = decision.selected
          ? decision.selected.effectivePriceCents * cartQuantity
          : 0;

        matched[i] = {
          item,
          selected: decision.selected,
          confidence: decision.confidence,
          lowConfidence: Boolean(decision.selected && decision.confidence < 45),
          alternatives: decision.alternatives,
          suggestions: decision.suggestions,
          cartQuantity,
          lineTotalCents,
        };

        storeDone += 1;
        completedSteps += 1;
        emitProgress(store, storeDone, 'searching', item.searchQuery);
      }
    };

    const workerCount = Math.min(concurrencyPerStore, parsedItems.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));

    // Validação em tempo real de estoque e preço no CEP via orderForms/simulation
    emitProgress(store, storeDone, 'simulating');
    if (typeof adapter.simulate === 'function') {
      const simMap = new Map<string, CartItemInput>();
      for (const entry of matched) {
        for (const cand of [
          entry.selected,
          ...entry.alternatives,
          ...(entry.suggestions ?? []),
        ]) {
          if (cand && !simMap.has(cand.skuId)) {
            simMap.set(cand.skuId, { skuId: cand.skuId, qty: 1, sellerId: cand.sellerId });
          }
        }
      }
      const simInputs = Array.from(simMap.values());
      if (simInputs.length > 0) {
        const simResults: Map<string, SimulatedSkuResult> | null = await adapter
          .simulate(simInputs, cleanCep)
          .catch(() => null);

        if (simResults && simResults.size > 0) {
          const applySim = (c: ProductCandidate): ProductCandidate | null => {
            const sim = simResults.get(c.skuId);
            if (!sim) return c;
            if (!sim.available) return null;
            const unitPriceCents =
              sim.sellingPriceCents > 0 ? sim.sellingPriceCents : c.unitPriceCents;
            const effectivePriceCents =
              c.measurementUnit === 'kg'
                ? Math.round(unitPriceCents * c.unitMultiplier)
                : unitPriceCents;
            return enrichCandidateMetrics({
              ...c,
              sellerId: sim.sellerId || c.sellerId,
              unitPriceCents,
              effectivePriceCents,
            });
          };

          for (const entry of matched) {
            const validOptions = [entry.selected, ...entry.alternatives]
              .filter((c): c is ProductCandidate => Boolean(c))
              .map(applySim)
              .filter((c): c is ProductCandidate => c !== null);

            entry.selected = validOptions[0] ?? null;
            entry.alternatives = validOptions.slice(1, 15);
            entry.suggestions = (entry.suggestions ?? [])
              .map(applySim)
              .filter((c): c is ProductCandidate => c !== null);
            entry.lowConfidence = Boolean(entry.selected && entry.confidence < 45);
            entry.cartQuantity = entry.selected
              ? computeCartQuantity(entry.item, entry.selected)
              : entry.item.quantity;
            entry.lineTotalCents = entry.selected
              ? entry.selected.effectivePriceCents * entry.cartQuantity
              : 0;
          }
        }
      }
    }

    completedSteps += 1;
    emitProgress(store, storeDone, 'done');

    const missing: ParsedListItem[] = [];
    const lowConfidence: MatchedItem[] = [];
    let totalCents = 0;
    for (const entry of matched) {
      if (!entry.selected) {
        missing.push(entry.item);
      } else {
        totalCents += entry.lineTotalCents;
        if (entry.lowConfidence) {
          lowConfidence.push(entry);
        }
      }
    }

    const rawCartUrl = buildRawCartUrl(adapter, matched);
    const cartLink = await deps.repo.createCartLink(comparisonId, store.id, rawCartUrl);
    const matchedCount = parsedItems.length - missing.length;
    const belowMinOrder =
      store.minOrderCents > 0 && totalCents > 0 && totalCents < store.minOrderCents;

    return {
      storeId: store.id,
      storeName: store.name,
      group: store.group,
      totalCents,
      matchedCount,
      totalItems: parsedItems.length,
      sameCoverage: matchedCount === parsedItems.length,
      missing,
      lowConfidence,
      matched,
      shortCartUrl: `${publicBase}/r/${cartLink.code}`,
      rawCartUrl,
      minOrderCents: store.minOrderCents,
      estimatedShippingCents: store.estimatedShippingCents,
      belowMinOrder,
      missingEstimatedCents: 0,
      missingFallbackStoreName: null,
      estimatedFullCents: totalCents,
      shippingNote: store.shippingNote,
      quotedAt,
    };
  };

  // Executa todos os mercados em paralelo (domínios distintos)
  const results = await Promise.all(stores.map((store) => processStore(store)));

  enrichMissingEstimates(results, parsedItems);
  sortStoreResults(results, parsedItems);

  const savings = computeSavings(results);
  const storeMap = new Map(stores.map((s) => [s.id, s]));
  const splitRecommendation = await computeBestTwoStoreSplit({
    stores: results,
    items: parsedItems,
    storeMap,
    adapterFactory,
    repo: deps.repo,
    comparisonId,
    publicBaseUrl: publicBase,
  });

  const response: ComparisonResponse = {
    comparisonId,
    cep: cleanCep,
    items: parsedItems,
    stores: results,
    cheapestStoreId: savings.cheapestStoreId,
    savingsCents: savings.savingsCents,
    comparedAgainstStoreName: savings.comparedAgainstStoreName,
    savingsPercent: savings.savingsPercent,
    savingsBasis: savings.savingsBasis,
    commonItemsCount: savings.commonItemsCount,
    splitRecommendation,
    quotedAt,
  };

  await deps.repo.saveComparison(cleanCep, rawText, response, input.userId);
  return response;
}

export interface SwapBrandInput {
  comparisonId: string;
  storeId: StoreId;
  itemId: string;
  skuId: string;
  applyAllStores?: boolean;
  userId?: string;
}

/** Troca instantânea de marca usando os candidatos alternativos já carregados. */
export async function swapBrandInComparison(
  input: SwapBrandInput,
  deps: CompareDependencies
): Promise<ComparisonResponse> {
  const comparison = await deps.repo.getComparison(input.comparisonId);
  if (!comparison) {
    throw new Error('Comparação não encontrada.');
  }

  const stores = await deps.repo.getActiveStores();
  const storeMap = new Map(stores.map((s) => [s.id, s]));
  const adapterFactory = deps.adapterFactory ?? defaultAdapterFactory;
  const publicBase = (deps.publicBaseUrl ?? process.env.PUBLIC_BASE_URL ?? 'http://localhost:3001').replace(
    /\/$/,
    ''
  );

  let chosenBrand = '';
  let chosenQuery = '';

  const targetStore = comparison.stores.find((s) => s.storeId === input.storeId);
  const targetEntry = targetStore?.matched.find((m) => m.item.id === input.itemId);
  if (!targetStore || !targetEntry) {
    throw new Error('Item ou loja não encontrados nesta comparação.');
  }

  const allOptions = [
    targetEntry.selected,
    ...targetEntry.alternatives,
    ...(targetEntry.suggestions ?? []),
  ].filter((c): c is ProductCandidate => Boolean(c));
  const newCandidate = allOptions.find((c) => c.skuId === input.skuId);
  if (!newCandidate) {
    throw new Error('SKU alternativo não encontrado.');
  }

  chosenBrand = newCandidate.brand;
  chosenQuery = targetEntry.item.searchQuery;

  if (input.userId && chosenBrand) {
    await deps.repo.setBrandPref(input.userId, chosenQuery, chosenBrand);
  }

  for (const storeRes of comparison.stores) {
    const isTargetStore = storeRes.storeId === input.storeId;
    if (!isTargetStore && !input.applyAllStores) continue;

    const entry = storeRes.matched.find((m) => m.item.id === input.itemId);
    if (!entry) continue;

    const candidates = [
      entry.selected,
      ...entry.alternatives,
      ...(entry.suggestions ?? []),
    ].filter((c): c is ProductCandidate => Boolean(c));
    const replacement = isTargetStore
      ? newCandidate
      : candidates.find((c) => normalizeText(c.brand) === normalizeText(chosenBrand));

    if (!replacement) continue;

    const prevSelected = entry.selected;
    entry.selected = replacement;
    entry.cartQuantity = computeCartQuantity(entry.item, replacement);
    entry.lineTotalCents = replacement.effectivePriceCents * entry.cartQuantity;
    entry.confidence = 95;
    entry.lowConfidence = false;
    entry.alternatives = [
      ...(prevSelected && prevSelected.skuId !== replacement.skuId ? [prevSelected] : []),
      ...entry.alternatives.filter((a) => a.skuId !== replacement.skuId),
    ].slice(0, 14);
    entry.suggestions = (entry.suggestions ?? []).filter((s) => s.skuId !== replacement.skuId);

    storeRes.missing = storeRes.matched.filter((m) => !m.selected).map((m) => m.item);
    storeRes.matchedCount = storeRes.totalItems - storeRes.missing.length;
    storeRes.totalCents = storeRes.matched.reduce((sum, m) => sum + m.lineTotalCents, 0);
    storeRes.belowMinOrder =
      storeRes.minOrderCents > 0 &&
      storeRes.totalCents > 0 &&
      storeRes.totalCents < storeRes.minOrderCents;

    const storeCfg = storeMap.get(storeRes.storeId);
    if (storeCfg) {
      const adapter = adapterFactory(storeCfg);
      storeRes.rawCartUrl = buildRawCartUrl(adapter, storeRes.matched);
      const link = await deps.repo.createCartLink(
        comparison.comparisonId,
        storeRes.storeId,
        storeRes.rawCartUrl
      );
      storeRes.shortCartUrl = `${publicBase}/r/${link.code}`;
    }
  }

  enrichMissingEstimates(comparison.stores, comparison.items);
  sortStoreResults(comparison.stores, comparison.items);

  const savings = computeSavings(comparison.stores);
  comparison.cheapestStoreId = savings.cheapestStoreId;
  comparison.savingsCents = savings.savingsCents;
  comparison.comparedAgainstStoreName = savings.comparedAgainstStoreName;
  comparison.savingsPercent = savings.savingsPercent;
  comparison.savingsBasis = savings.savingsBasis;
  comparison.commonItemsCount = savings.commonItemsCount;
  comparison.splitRecommendation = await computeBestTwoStoreSplit({
    stores: comparison.stores,
    items: comparison.items,
    storeMap,
    adapterFactory,
    repo: deps.repo,
    comparisonId: comparison.comparisonId,
    publicBaseUrl: publicBase,
  });

  await deps.repo.updateComparison(comparison.comparisonId, comparison);
  return comparison;
}

export interface SearchBrandInput {
  comparisonId: string;
  storeId: StoreId;
  itemId: string;
  query: string;
}

/** Busca sob demanda uma marca ou produto específico na loja sem refazer a comparação inteira. */
export async function searchBrandInComparison(
  input: SearchBrandInput,
  deps: CompareDependencies
): Promise<{ candidates: ProductCandidate[]; comparison: ComparisonResponse }> {
  const comparison = await deps.repo.getComparison(input.comparisonId);
  if (!comparison) {
    throw new Error('Comparação não encontrada.');
  }

  const targetStore = comparison.stores.find((s) => s.storeId === input.storeId);
  const targetEntry = targetStore?.matched.find((m) => m.item.id === input.itemId);
  if (!targetStore || !targetEntry) {
    throw new Error('Item ou loja não encontrados nesta comparação.');
  }

  const stores = await deps.repo.getActiveStores();
  const storeCfg = stores.find((s) => s.id === input.storeId);
  if (!storeCfg) {
    throw new Error('Configuração da loja não encontrada.');
  }

  const adapterFactory = deps.adapterFactory ?? defaultAdapterFactory;
  const adapter = adapterFactory(storeCfg);
  const cleanCep = comparison.cep.replace(/\D/g, '');
  const regionCacheKey = `r:${storeCfg.id}:${cleanCep}`;
  let regionId = await deps.cache.get<string | null>(regionCacheKey);
  if (regionId === null) {
    regionId = await adapter.getRegionId(cleanCep).catch(() => null);
    if (regionId) {
      await deps.cache.set(regionCacheKey, regionId);
    }
  }

  const baseSearch = stripTrailingSize(targetEntry.item.searchQuery);
  const mainToken = normalizeText(baseSearch)
    .split(/\s+/)
    .find((t) => t.length > 2);
  const queryNorm = normalizeText(input.query);
  const candidateQueries: string[] = [];
  if (mainToken && !queryNorm.includes(mainToken)) {
    candidateQueries.push(`${baseSearch} ${input.query.trim()}`.trim());
  }
  candidateQueries.push(input.query.trim());

  let found: ProductCandidate[] = [];
  for (const q of candidateQueries) {
    found = await adapter.search(q, regionId, 25).catch(() => []);
    if (found.length > 0) break;
  }

  if (found.length > 0 && typeof adapter.simulate === 'function') {
    const simInputs: CartItemInput[] = found.map((c) => ({
      skuId: c.skuId,
      qty: 1,
      sellerId: c.sellerId,
    }));
    const simResults = await adapter.simulate(simInputs, cleanCep).catch(() => null);
    if (simResults && simResults.size > 0) {
      found = found
        .map((c) => {
          const sim = simResults.get(c.skuId);
          if (!sim) return c;
          if (!sim.available) return null;
          const unitPriceCents =
            sim.sellingPriceCents > 0 ? sim.sellingPriceCents : c.unitPriceCents;
          const effectivePriceCents =
            c.measurementUnit === 'kg'
              ? Math.round(unitPriceCents * c.unitMultiplier)
              : unitPriceCents;
          return enrichCandidateMetrics({
            ...c,
            sellerId: sim.sellerId || c.sellerId,
            unitPriceCents,
            effectivePriceCents,
          });
        })
        .filter((c): c is ProductCandidate => c !== null);
    }
  }

  const existingIds = new Set<string>(
    [targetEntry.selected, ...targetEntry.alternatives]
      .filter((c): c is ProductCandidate => Boolean(c))
      .map((c) => c.skuId)
  );

  const newlyAdded: ProductCandidate[] = [];
  for (const cand of found) {
    if (existingIds.has(cand.skuId)) continue;
    existingIds.add(cand.skuId);
    newlyAdded.push(cand);
    if (newlyAdded.length >= 10) break;
  }

  if (newlyAdded.length > 0) {
    targetEntry.alternatives = [...targetEntry.alternatives, ...newlyAdded].slice(0, 25);
    if (!targetEntry.selected) {
      const existingSugIds = new Set((targetEntry.suggestions ?? []).map((s) => s.skuId));
      targetEntry.suggestions = [
        ...(targetEntry.suggestions ?? []),
        ...newlyAdded.filter((c) => !existingSugIds.has(c.skuId)),
      ].slice(0, 12);
    }
    await deps.repo.updateComparison(comparison.comparisonId, comparison);
  }

  const queryTokens = queryNorm.split(/\s+/).filter((t) => t.length > 1);
  const matchingExisting = [targetEntry.selected, ...targetEntry.alternatives]
    .filter((c): c is ProductCandidate => Boolean(c))
    .filter((c) => {
      const hay = normalizeText(`${c.brand} ${c.name}`);
      return queryTokens.some((t) => hay.includes(t));
    });

  const mergedById = new Map<string, ProductCandidate>();
  for (const c of [...newlyAdded, ...matchingExisting]) {
    if (!mergedById.has(c.skuId)) {
      mergedById.set(c.skuId, c);
    }
  }

  return {
    candidates: Array.from(mergedById.values()).slice(0, 12),
    comparison,
  };
}

export interface UpdateQuantityInput {
  comparisonId: string;
  itemId: string;
  quantity: number;
}

export interface RemoveItemInput {
  comparisonId: string;
  itemId: string;
}

/** Remove completamente um item da comparação e recalcula totais, links e economia sem consumir cota. */
export async function removeItemFromComparison(
  input: RemoveItemInput,
  deps: CompareDependencies
): Promise<ComparisonResponse> {
  const comparison = await deps.repo.getComparison(input.comparisonId);
  if (!comparison) {
    throw new Error('Comparação não encontrada.');
  }

  const prevCount = comparison.items.length;
  comparison.items = comparison.items.filter((item) => item.id !== input.itemId);
  if (comparison.items.length === prevCount) {
    throw new Error('Item não encontrado nesta comparação.');
  }

  const stores = await deps.repo.getActiveStores();
  const storeMap = new Map(stores.map((s) => [s.id, s]));
  const adapterFactory = deps.adapterFactory ?? defaultAdapterFactory;
  const publicBase = (
    deps.publicBaseUrl ??
    process.env.PUBLIC_BASE_URL ??
    'http://localhost:3001'
  ).replace(/\/$/, '');

  for (const storeRes of comparison.stores) {
    storeRes.matched = storeRes.matched.filter((m) => m.item.id !== input.itemId);
    storeRes.missing = storeRes.missing.filter((m) => m.id !== input.itemId);
    storeRes.lowConfidence = storeRes.lowConfidence.filter((m) => m.item.id !== input.itemId);
    storeRes.totalItems = comparison.items.length;
    storeRes.matchedCount = storeRes.matched.filter((m) => m.selected !== null).length;
    storeRes.totalCents = storeRes.matched.reduce((sum, m) => sum + m.lineTotalCents, 0);
    storeRes.belowMinOrder =
      storeRes.minOrderCents > 0 &&
      storeRes.totalCents > 0 &&
      storeRes.totalCents < storeRes.minOrderCents;

    const storeCfg = storeMap.get(storeRes.storeId);
    if (storeCfg && storeRes.matchedCount > 0) {
      const adapter = adapterFactory(storeCfg);
      storeRes.rawCartUrl = buildRawCartUrl(adapter, storeRes.matched);
      const link = await deps.repo.createCartLink(
        comparison.comparisonId,
        storeRes.storeId,
        storeRes.rawCartUrl
      );
      storeRes.shortCartUrl = `${publicBase}/r/${link.code}`;
    } else {
      storeRes.rawCartUrl = '';
      storeRes.shortCartUrl = '';
    }
  }

  enrichMissingEstimates(comparison.stores, comparison.items);
  sortStoreResults(comparison.stores, comparison.items);

  const savings = computeSavings(comparison.stores);
  comparison.cheapestStoreId = savings.cheapestStoreId;
  comparison.savingsCents = savings.savingsCents;
  comparison.comparedAgainstStoreName = savings.comparedAgainstStoreName;
  comparison.savingsPercent = savings.savingsPercent;
  comparison.savingsBasis = savings.savingsBasis;
  comparison.commonItemsCount = savings.commonItemsCount;
  comparison.splitRecommendation =
    comparison.items.length >= 2
      ? await computeBestTwoStoreSplit({
          stores: comparison.stores,
          items: comparison.items,
          storeMap,
          adapterFactory,
          repo: deps.repo,
          comparisonId: comparison.comparisonId,
          publicBaseUrl: publicBase,
        })
      : null;

  await deps.repo.updateComparison(comparison.comparisonId, comparison);
  return comparison;
}

/** Atualiza a quantidade de um item (ou remove se <= 0) em todos os mercados sem refazer busca nem consumir cota. */
export async function updateItemQuantityInComparison(
  input: UpdateQuantityInput,
  deps: CompareDependencies
): Promise<ComparisonResponse> {
  if (input.quantity <= 0) {
    return removeItemFromComparison(
      { comparisonId: input.comparisonId, itemId: input.itemId },
      deps
    );
  }

  const comparison = await deps.repo.getComparison(input.comparisonId);
  if (!comparison) {
    throw new Error('Comparação não encontrada.');
  }

  const nextQty = Math.max(1, Math.min(50, Math.round(input.quantity)));
  const stores = await deps.repo.getActiveStores();
  const storeMap = new Map(stores.map((s) => [s.id, s]));
  const adapterFactory = deps.adapterFactory ?? defaultAdapterFactory;
  const publicBase = (
    deps.publicBaseUrl ??
    process.env.PUBLIC_BASE_URL ??
    'http://localhost:3001'
  ).replace(/\/$/, '');

  let foundAny = false;
  comparison.items = comparison.items.map((item) => {
    if (item.id !== input.itemId) return item;
    foundAny = true;
    return {
      ...item,
      quantity: nextQty,
      requestedSize: undefined,
      requestedCount: undefined,
    };
  });

  if (!foundAny) {
    throw new Error('Item não encontrado nesta comparação.');
  }

  for (const storeRes of comparison.stores) {
    const entry = storeRes.matched.find((m) => m.item.id === input.itemId);
    if (!entry) continue;

    entry.item = {
      ...entry.item,
      quantity: nextQty,
      requestedSize: undefined,
      requestedCount: undefined,
    };
    entry.cartQuantity = nextQty;
    entry.lineTotalCents = entry.selected ? entry.selected.effectivePriceCents * nextQty : 0;

    storeRes.totalCents = storeRes.matched.reduce((sum, m) => sum + m.lineTotalCents, 0);
    storeRes.belowMinOrder =
      storeRes.minOrderCents > 0 &&
      storeRes.totalCents > 0 &&
      storeRes.totalCents < storeRes.minOrderCents;

    const storeCfg = storeMap.get(storeRes.storeId);
    if (storeCfg) {
      const adapter = adapterFactory(storeCfg);
      storeRes.rawCartUrl = buildRawCartUrl(adapter, storeRes.matched);
      const link = await deps.repo.createCartLink(
        comparison.comparisonId,
        storeRes.storeId,
        storeRes.rawCartUrl
      );
      storeRes.shortCartUrl = `${publicBase}/r/${link.code}`;
    }
  }

  enrichMissingEstimates(comparison.stores, comparison.items);
  sortStoreResults(comparison.stores, comparison.items);

  const savings = computeSavings(comparison.stores);
  comparison.cheapestStoreId = savings.cheapestStoreId;
  comparison.savingsCents = savings.savingsCents;
  comparison.comparedAgainstStoreName = savings.comparedAgainstStoreName;
  comparison.savingsPercent = savings.savingsPercent;
  comparison.savingsBasis = savings.savingsBasis;
  comparison.commonItemsCount = savings.commonItemsCount;
  comparison.splitRecommendation = await computeBestTwoStoreSplit({
    stores: comparison.stores,
    items: comparison.items,
    storeMap,
    adapterFactory,
    repo: deps.repo,
    comparisonId: comparison.comparisonId,
    publicBaseUrl: publicBase,
  });

  await deps.repo.updateComparison(comparison.comparisonId, comparison);
  return comparison;
}
