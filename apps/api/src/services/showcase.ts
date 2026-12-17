import { VtexAdapter, type StoreAdapter } from '@cestavoa/adapters';
import { pickBest } from '@cestavoa/matching';
import type { ProductCandidate, StoreConfig } from '@cestavoa/shared';
import type { CacheStore } from '../lib/cache.js';
import type { Repository } from '../lib/repository.js';

export type ShowcaseCategory =
  | 'Laticínios & Ovos'
  | 'Açougue'
  | 'Hortifrúti'
  | 'Mercearia & Café'
  | 'Padaria & Lanches'
  | 'Limpeza & Bebidas';

export interface ShowcaseItemSeed {
  id: string;
  name: string;
  unit: string;
  category: ShowcaseCategory;
  listLine: string;
  searchQuery: string;
}

export interface ShowcaseProduct {
  id: string;
  name: string;
  unit: string;
  category: ShowcaseCategory;
  listLine: string;
  imageUrl: string | null;
  minPriceCents: number | null;
  maxPriceCents: number | null;
  sampleBrand: string | null;
  sampleName: string | null;
  storeName: string | null;
  discountPercent?: number;
}

export interface ShowcaseResponse {
  cep: string;
  updatedAt: string;
  items: ShowcaseProduct[];
}

export const SHOWCASE_SEEDS: ShowcaseItemSeed[] = [
  // Laticínios & Ovos
  { id: 'leite-integral', name: 'Leite Integral UHT', unit: 'Caixa 1L', category: 'Laticínios & Ovos', listLine: '1 caixa de leite integral', searchQuery: 'leite longa vida integral 1l' },
  { id: 'leite-desnatado', name: 'Leite Desnatado UHT', unit: 'Caixa 1L', category: 'Laticínios & Ovos', listLine: '1 litro leite desnatado', searchQuery: 'leite longa vida desnatado 1l' },
  { id: 'ovos-brancos', name: 'Ovos Brancos', unit: 'Cartela c/ 12 un.', category: 'Laticínios & Ovos', listLine: '12 ovos', searchQuery: 'ovos brancos cartela 12' },
  { id: 'queijo-minas', name: 'Queijo Minas Frescal', unit: 'Peça ~300g', category: 'Laticínios & Ovos', listLine: '300g queijo minas frescal', searchQuery: 'queijo minas frescal' },
  { id: 'mussarela', name: 'Queijo Muçarela Fatiado', unit: 'Bandeja 200g', category: 'Laticínios & Ovos', listLine: '200g queijo mussarela fatiado', searchQuery: 'queijo mussarela fatiado' },
  { id: 'requeijao', name: 'Requeijão Cremoso', unit: 'Pote 200g', category: 'Laticínios & Ovos', listLine: '1 pote requeijao tradicional', searchQuery: 'requeijao cremoso tradicional 200g' },
  { id: 'creme-ricota', name: 'Creme de Ricota Light', unit: 'Pote 200g', category: 'Laticínios & Ovos', listLine: '1 pote creme de ricota light', searchQuery: 'creme de ricota light' },
  { id: 'iogurte-natural', name: 'Iogurte Natural Desnatado', unit: 'Pote 170g', category: 'Laticínios & Ovos', listLine: '1 iogurte natural sem acucar', searchQuery: 'iogurte natural desnatado' },
  { id: 'manteiga', name: 'Manteiga com Sal', unit: 'Pote 200g', category: 'Laticínios & Ovos', listLine: '1 manteiga com sal 200g', searchQuery: 'manteiga com sal 200g' },

  // Açougue
  { id: 'patinho-moido', name: 'Carne Moída Patinho', unit: 'Pacote 500g', category: 'Açougue', listLine: '500g carne moida patinho', searchQuery: 'carne moida patinho 500g' },
  { id: 'peito-frango', name: 'Peito de Frango Sem Osso', unit: 'Pacote 1kg', category: 'Açougue', listLine: '1kg peito de frango sem osso', searchQuery: 'file de peito de frango 1kg' },
  { id: 'alcatra', name: 'Bife de Alcatra Bovina', unit: 'Bandeja ~500g', category: 'Açougue', listLine: '500g bife de alcatra', searchQuery: 'alcatra bovina' },
  { id: 'peito-peru', name: 'Peito de Peru Defumado', unit: 'Bandeja 200g', category: 'Açougue', listLine: '200g peito de peru fatiado', searchQuery: 'peito de peru fatiado' },

  // Hortifrúti
  { id: 'banana-prata', name: 'Banana Prata', unit: '1kg', category: 'Hortifrúti', listLine: '1kg banana prata', searchQuery: 'banana prata' },
  { id: 'maca-fuji', name: 'Maçã Gala / Fuji', unit: '1kg', category: 'Hortifrúti', listLine: '1kg maca', searchQuery: 'maca fuji' },
  { id: 'laranja-pera', name: 'Laranja Pera', unit: '1kg', category: 'Hortifrúti', listLine: '1kg laranja pera', searchQuery: 'laranja pera' },
  { id: 'morango', name: 'Morango Bandeja', unit: 'Bandeja 250g', category: 'Hortifrúti', listLine: '1 bandeja morango', searchQuery: 'morango bandeja' },
  { id: 'tomate-italiano', name: 'Tomate Italiano', unit: '1kg', category: 'Hortifrúti', listLine: '1kg tomate', searchQuery: 'tomate italiano' },
  { id: 'cebola-branca', name: 'Cebola Nacional', unit: '1kg', category: 'Hortifrúti', listLine: '1kg cebola', searchQuery: 'cebola branca' },
  { id: 'batata-inglesa', name: 'Batata Lavada', unit: '1kg', category: 'Hortifrúti', listLine: '1kg batata inglesa', searchQuery: 'batata lavada' },

  // Mercearia & Café
  { id: 'arroz-5kg', name: 'Arroz Branco Tipo 1', unit: 'Pacote 5kg', category: 'Mercearia & Café', listLine: '1 arroz branco 5kg', searchQuery: 'arroz branco tipo 1 5kg' },
  { id: 'feijao-carioca', name: 'Feijão Carioca Tipo 1', unit: 'Pacote 1kg', category: 'Mercearia & Café', listLine: '1 feijao carioca 1kg', searchQuery: 'feijao carioca tipo 1 1kg' },
  { id: 'cafe-500g', name: 'Café Torrado e Moído', unit: 'Pacote 500g', category: 'Mercearia & Café', listLine: '1 cafe 500g', searchQuery: 'cafe 3 coracoes tradicional 500g' },
  { id: 'azeite-500ml', name: 'Azeite Extra Virgem', unit: 'Vidro 500ml', category: 'Mercearia & Café', listLine: '1 azeite extra virgem 500ml', searchQuery: 'azeite extra virgem 500ml' },
  { id: 'oleo-soja', name: 'Óleo de Soja', unit: 'Garrafa 900ml', category: 'Mercearia & Café', listLine: '1 oleo de soja 900ml', searchQuery: 'oleo de soja 900ml' },
  { id: 'macarrao-espaguete', name: 'Macarrão Espaguete', unit: 'Pacote 500g', category: 'Mercearia & Café', listLine: '1 macarrao espaguete 500g', searchQuery: 'macarrao espaguete 500g' },
  { id: 'molho-tomate', name: 'Molho de Tomate Tradicional', unit: 'Sachê 300g', category: 'Mercearia & Café', listLine: '1 molho de tomate', searchQuery: 'molho de tomate tradicional' },

  // Padaria & Lanches
  { id: 'pao-integral', name: 'Pão de Forma Integral', unit: 'Pacote ~400g', category: 'Padaria & Lanches', listLine: '1 pacote pao de forma integral', searchQuery: 'pao de forma integral' },
  { id: 'rap10', name: 'Wrap Integral Rap10', unit: 'Pacote', category: 'Padaria & Lanches', listLine: '1 pacote wrap integral rap10', searchQuery: 'rap10 integral' },
  { id: 'aveia-flocos', name: 'Aveia em Flocos', unit: 'Caixa / Pacote 165g+', category: 'Padaria & Lanches', listLine: '1 aveia em flocos', searchQuery: 'aveia em flocos' },
  { id: 'tapioca', name: 'Goma de Tapioca', unit: 'Pacote 500g', category: 'Padaria & Lanches', listLine: '500g goma de tapioca', searchQuery: 'goma de tapioca 500g' },

  // Limpeza & Bebidas
  { id: 'detergente', name: 'Detergente Líquido Neutro', unit: 'Frasco 500ml', category: 'Limpeza & Bebidas', listLine: '1 detergente liquido neutro 500ml', searchQuery: 'detergente liquido ype 500ml' },
  { id: 'papel-higienico', name: 'Papel Higiênico Folha Dupla', unit: 'Pacote c/ 12 rolos', category: 'Limpeza & Bebidas', listLine: '1 papel higienico folha dupla 12 rolos', searchQuery: 'papel higienico folha dupla 12' },
];

async function runPool<T>(tasks: Array<() => Promise<T>>, concurrency: number): Promise<T[]> {
  const results = new Array<T>(tasks.length);
  let cursor = 0;

  async function worker() {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= tasks.length) break;
      results[idx] = await tasks[idx]();
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker())
  );
  return results;
}

export async function getShowcaseCatalog(params: {
  repo: Repository;
  cache: CacheStore;
  adapterFactory?: (store: StoreConfig) => StoreAdapter;
  cep?: string;
}): Promise<ShowcaseResponse> {
  const cleanCep = (params.cep ?? '30130010').replace(/\D/g, '') || '30130010';
  const cepPrefix = cleanCep.slice(0, 5);
  const cacheKey = `showcase:v1:${cepPrefix}`;

  const cached = await params.cache.get<ShowcaseResponse>(cacheKey);
  if (cached) {
    return cached;
  }

  const adapterFactory =
    params.adapterFactory ?? ((store: StoreConfig) => VtexAdapter.fromStoreConfig(store));
  const stores = (await params.repo.getActiveStores()).slice(0, 3);

  const storeEntries = await Promise.all(
    stores.map(async (store) => {
      const adapter = adapterFactory(store);
      let regionId: string | null = null;
      try {
        regionId = await adapter.getRegionId(cleanCep);
      } catch {
        regionId = null;
      }
      return { store, adapter, regionId };
    })
  );

  const items = await runPool(
    SHOWCASE_SEEDS.map((seed) => async (): Promise<ShowcaseProduct> => {
      const matches: Array<{ storeName: string; candidate: ProductCandidate }> = [];

      await Promise.all(
        storeEntries.map(async ({ store, adapter, regionId }) => {
          try {
            const candidates = await adapter.search(seed.searchQuery, regionId, 12);
            const decision = pickBest(seed.searchQuery, candidates);
            const chosen = decision.selected ?? candidates[0] ?? null;
            if (chosen && chosen.effectivePriceCents > 0) {
              matches.push({ storeName: store.name, candidate: chosen });
            }
          } catch {
            // ignora falha individual de loja na vitrine
          }
        })
      );

      if (matches.length === 0) {
        return {
          id: seed.id,
          name: seed.name,
          unit: seed.unit,
          category: seed.category,
          listLine: seed.listLine,
          imageUrl: null,
          minPriceCents: null,
          maxPriceCents: null,
          sampleBrand: null,
          sampleName: null,
          storeName: null,
        };
      }

      const prices = matches.map((m) => m.candidate.effectivePriceCents);
      const minPriceCents = Math.min(...prices);
      const maxPriceCents = Math.max(...prices);
      const withImage = matches
        .filter((m) => Boolean(m.candidate.imageUrl && m.candidate.imageUrl.startsWith('http')))
        .sort((a, b) => a.candidate.effectivePriceCents - b.candidate.effectivePriceCents);
      const preferred =
        withImage[0] ??
        [...matches].sort((a, b) => a.candidate.effectivePriceCents - b.candidate.effectivePriceCents)[0];

      return {
        id: seed.id,
        name: seed.name,
        unit: seed.unit,
        category: seed.category,
        listLine: seed.listLine,
        imageUrl: preferred.candidate.imageUrl || null,
        minPriceCents,
        maxPriceCents,
        sampleBrand: preferred.candidate.brand || null,
        sampleName: preferred.candidate.name || null,
        storeName: preferred.storeName,
        discountPercent: preferred.candidate.discountPercent,
      };
    }),
    6
  );

  const response: ShowcaseResponse = {
    cep: cleanCep,
    updatedAt: new Date().toISOString(),
    items,
  };

  if (items.some((i) => i.imageUrl || i.minPriceCents !== null)) {
    await params.cache.set(cacheKey, response, 6 * 60 * 60);
  }

  return response;
}
