import type { ProductCandidate, SearchMode, StoreConfig } from '@cestavoa/shared';

export interface CartItemInput {
  skuId: string;
  qty: number;
  sellerId: string;
}

export interface SimulatedSkuResult {
  skuId: string;
  available: boolean;
  sellingPriceCents: number;
  sellerId: string;
}

export interface StoreAdapter {
  getRegionId(cep: string): Promise<string | null>;
  search(query: string, regionId?: string | null, limit?: number): Promise<ProductCandidate[]>;
  simulate?(items: CartItemInput[], cep: string): Promise<Map<string, SimulatedSkuResult> | null>;
  cartLink(items: CartItemInput[]): string;
}

export interface VtexAdapterOptions {
  baseUrl: string;
  salesChannel?: string;
  searchMode?: SearchMode;
  checkoutBaseUrl?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

interface VtexOffer {
  Price?: number;
  ListPrice?: number;
  AvailableQuantity?: number;
}

interface VtexSeller {
  sellerId: string;
  sellerDefault?: boolean;
  commertialOffer?: VtexOffer;
}

interface VtexSku {
  itemId: string;
  nameComplete?: string;
  measurementUnit?: string;
  unitMultiplier?: number;
  images?: { imageUrl?: string }[];
  sellers?: VtexSeller[];
}

interface VtexProduct {
  productId: string;
  productName?: string;
  brand?: string;
  items?: VtexSku[];
}

function formatBrlShort(cents: number): string {
  return 'R$ ' + (cents / 100).toFixed(2).replace('.', ',');
}

function extractPackQuantityForEggs(name: string): number | undefined {
  const norm = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (!/\bovos?\b/.test(norm)) return undefined;

  const m =
    norm.match(/(?:c\/|com|bandeja|cartela|caixa|pente)\s*(6|10|12|15|20|30)\b/) ??
    norm.match(/\b(6|10|12|15|20|30)\s*(?:un|unid|unidades|ovos)\b/);
  return m ? parseInt(m[1], 10) : undefined;
}

function extractPackSize(
  name: string,
  measurementUnit: string,
  unitMultiplier: number
): { value: number; unit: 'g' | 'ml' } | undefined {
  // Fração pesável na VTEX (ex.: queijo unitMultiplier=0.1 -> 100g, banana 0.8 -> 800g)
  if (measurementUnit === 'kg' && unitMultiplier > 0 && unitMultiplier < 1) {
    return { value: Math.round(unitMultiplier * 1000), unit: 'g' };
  }

  const matches = [...name.matchAll(/(\d+(?:[.,]\d+)?)\s*(kg|g|gr|l|ml)\b/gi)];
  const last = matches[matches.length - 1];
  if (last) {
    const val = parseFloat(last[1].replace(',', '.'));
    const unit = last[2].toLowerCase();
    if (val > 0) {
      if (unit === 'kg') return { value: Math.round(val * 1000), unit: 'g' };
      if (unit === 'g' || unit === 'gr') return { value: Math.round(val), unit: 'g' };
      if (unit === 'l') return { value: Math.round(val * 1000), unit: 'ml' };
      if (unit === 'ml') return { value: Math.round(val), unit: 'ml' };
    }
  }

  if (measurementUnit === 'kg' && unitMultiplier > 0) {
    return { value: Math.round(unitMultiplier * 1000), unit: 'g' };
  }
  return undefined;
}

/** Calcula desconto promocional, embalagem real e preço normalizado (R$/kg, R$/L, R$/ovo). */
export function enrichCandidateMetrics(c: ProductCandidate): ProductCandidate {
  const discountPercent =
    c.listPriceCents && c.listPriceCents > c.effectivePriceCents
      ? Math.round(((c.listPriceCents - c.effectivePriceCents) / c.listPriceCents) * 100)
      : undefined;

  const packQuantity = c.packQuantity ?? extractPackQuantityForEggs(c.name);
  const packSizeGramsOrMl =
    c.packSizeGramsOrMl ?? extractPackSize(c.name, c.measurementUnit, c.unitMultiplier);

  let normalizedUnitPriceLabel: string;
  if (packQuantity && packQuantity > 0) {
    const perEggCents = Math.round(c.effectivePriceCents / packQuantity);
    normalizedUnitPriceLabel = `${formatBrlShort(perEggCents)}/ovo (c/ ${packQuantity})`;
  } else if (packSizeGramsOrMl?.unit === 'g' && packSizeGramsOrMl.value > 0) {
    const perKgCents = Math.round((c.effectivePriceCents * 1000) / packSizeGramsOrMl.value);
    normalizedUnitPriceLabel = `${formatBrlShort(perKgCents)}/kg`;
  } else if (packSizeGramsOrMl?.unit === 'ml' && packSizeGramsOrMl.value > 0) {
    const perLCents = Math.round((c.effectivePriceCents * 1000) / packSizeGramsOrMl.value);
    normalizedUnitPriceLabel = `${formatBrlShort(perLCents)}/L`;
  } else {
    normalizedUnitPriceLabel = `${formatBrlShort(c.effectivePriceCents)}/un`;
  }

  return {
    ...c,
    discountPercent: discountPercent && discountPercent >= 5 ? discountPercent : undefined,
    packQuantity,
    packSizeGramsOrMl,
    normalizedUnitPriceLabel,
  };
}

/** Adapter unificado para lojas VTEX (Apoio Entrega, Super Nosso e Atacadão). */
export class VtexAdapter implements StoreAdapter {
  private readonly baseUrl: string;
  private readonly checkoutBaseUrl: string;
  private readonly sc: string;
  private readonly searchMode: SearchMode;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(options: VtexAdapterOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, '');
    this.checkoutBaseUrl = (options.checkoutBaseUrl ?? options.baseUrl).replace(/\/$/, '');
    this.sc = options.salesChannel ?? '1';
    this.searchMode = options.searchMode ?? 'intelligent-search';
    this.timeoutMs = options.timeoutMs ?? 6500;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  private getSignal(): AbortSignal | undefined {
    return this.timeoutMs > 0 ? AbortSignal.timeout(this.timeoutMs) : undefined;
  }

  static fromStoreConfig(store: StoreConfig, fetchFn?: typeof fetch): VtexAdapter {
    return new VtexAdapter({
      baseUrl: store.baseUrl,
      checkoutBaseUrl: store.checkoutBaseUrl,
      salesChannel: store.salesChannel,
      searchMode: store.searchMode,
      fetchFn,
    });
  }

  async getRegionId(cep: string): Promise<string | null> {
    const cleanCep = cep.replace(/\D/g, '');
    if (cleanCep.length !== 8) return null;

    const url =
      `${this.baseUrl}/api/checkout/pub/regions?` +
      new URLSearchParams({
        country: 'BRA',
        postalCode: cleanCep,
        sc: this.sc,
      }).toString();

    const r = await this.fetchFn(url, {
      signal: this.getSignal(),
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; cestavoa/1.0)',
      },
    });
    if (!r.ok) return null;
    const data = (await r.json()) as Array<{ id?: string }>;
    return data?.[0]?.id ?? null;
  }

  async search(query: string, regionId?: string | null, limit = 45): Promise<ProductCandidate[]> {
    const capped = Math.max(1, Math.min(limit, 50));
    if (this.searchMode === 'intelligent-search') {
      const hit = await this.searchIntelligent(query, regionId, capped);
      if (hit !== null && hit.length > 0) return hit;
    }
    return this.searchCatalogSystem(query, Math.max(capped, 45));
  }

  private async searchIntelligent(
    query: string,
    regionId?: string | null,
    limit = 45
  ): Promise<ProductCandidate[] | null> {
    const capped = Math.max(1, Math.min(limit, 50));
    const params = new URLSearchParams({
      query,
      count: String(capped),
      sc: this.sc,
    });
    if (regionId) params.set('regionId', regionId);

    const r = await this.fetchFn(
      `${this.baseUrl}/api/io/_v/api/intelligent-search/product_search/?${params.toString()}`,
      {
        signal: this.getSignal(),
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (compatible; cestavoa/1.0)',
        },
      }
    );
    // Fallback automático para catalog_system quando intelligent-search retorna 404/erro
    if (!r.ok) return null;
    const payload = (await r.json()) as { products?: VtexProduct[] };
    return this.mapProducts(payload.products ?? []);
  }

  private async searchCatalogSystem(query: string, limit = 45): Promise<ProductCandidate[]> {
    const capped = Math.max(1, Math.min(limit, 50));
    // Usa %20 em vez de '+' porque lojas VTEX como Apoio Entrega rejeitam '+' em ft= com HTTP 400
    const url =
      `${this.baseUrl}/api/catalog_system/pub/products/search/?` +
      `ft=${encodeURIComponent(query)}&_from=0&_to=${Math.max(0, capped - 1)}&O=OrderByScoreDESC&sc=${encodeURIComponent(this.sc)}`;
    const r = await this.fetchFn(url, {
      signal: this.getSignal(),
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; cestavoa/1.0)',
      },
    });
    if (!r.ok) return [];
    const products = (await r.json()) as VtexProduct[];
    return this.mapProducts(products);
  }

  private mapProducts(products: VtexProduct[]): ProductCandidate[] {
    return products.flatMap((x) => {
      const sku = x.items?.[0];
      const seller = sku?.sellers?.find((s) => s.sellerDefault) ?? sku?.sellers?.[0];
      const offer = seller?.commertialOffer;
      if (!sku || !seller || !offer || !offer.AvailableQuantity || !offer.Price) return [];

      const unitMultiplier = sku.unitMultiplier ?? 1;
      const measurementUnit = (sku.measurementUnit ?? 'un').toLowerCase();
      const unitPriceCents = Math.round(offer.Price * 100);
      const effectivePriceCents =
        measurementUnit === 'kg'
          ? Math.round(offer.Price * unitMultiplier * 100)
          : unitPriceCents;
      const rawListPriceCents =
        offer.ListPrice && offer.ListPrice > offer.Price
          ? Math.round(
              (measurementUnit === 'kg' ? offer.ListPrice * unitMultiplier : offer.ListPrice) * 100
            )
          : undefined;

      return [
        enrichCandidateMetrics({
          skuId: sku.itemId,
          productId: x.productId,
          sellerId: seller.sellerId,
          name: sku.nameComplete ?? x.productName ?? '',
          brand: x.brand ?? '',
          unitPriceCents,
          effectivePriceCents,
          listPriceCents: rawListPriceCents,
          measurementUnit,
          unitMultiplier,
          imageUrl: sku.images?.[0]?.imageUrl ?? '',
          available: true,
        }),
      ];
    });
  }

  async simulate(
    items: CartItemInput[],
    cep: string
  ): Promise<Map<string, SimulatedSkuResult> | null> {
    const cleanCep = cep.replace(/\D/g, '');
    if (cleanCep.length !== 8 || items.length === 0) return null;

    const uniqueMap = new Map<string, CartItemInput>();
    for (const item of items) {
      if (!uniqueMap.has(item.skuId)) {
        uniqueMap.set(item.skuId, item);
      }
    }
    const uniqueItems = Array.from(uniqueMap.values());
    const CHUNK_SIZE = 50;
    const chunks: CartItemInput[][] = [];
    for (let i = 0; i < uniqueItems.length; i += CHUNK_SIZE) {
      chunks.push(uniqueItems.slice(i, i + CHUNK_SIZE));
    }

    const result = new Map<string, SimulatedSkuResult>();
    let anySuccess = false;

    const simulateChunk = async (chunk: CartItemInput[]) => {
      try {
        const r = await this.fetchFn(
          `${this.baseUrl}/api/checkout/pub/orderForms/simulation?sc=${encodeURIComponent(this.sc)}`,
          {
            method: 'POST',
            signal: this.getSignal(),
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              'User-Agent': 'Mozilla/5.0 (compatible; cestavoa/1.0)',
            },
            body: JSON.stringify({
              items: chunk.map((i) => ({
                id: i.skuId,
                quantity: Math.max(1, i.qty),
                seller: i.sellerId,
              })),
              postalCode: cleanCep,
              country: 'BRA',
            }),
          }
        );
        if (!r.ok) return;

        const payload = (await r.json()) as {
          items?: Array<{
            id?: string;
            availability?: string;
            sellingPrice?: number;
            price?: number;
            seller?: string;
          }>;
        };

        anySuccess = true;
        const seenInChunk = new Set<string>();
        for (const item of payload.items ?? []) {
          if (!item.id) continue;
          const skuId = String(item.id);
          seenInChunk.add(skuId);
          result.set(skuId, {
            skuId,
            available: item.availability === 'available',
            sellingPriceCents: Math.round(Number(item.sellingPrice ?? item.price ?? 0)),
            sellerId: String(item.seller ?? '1'),
          });
        }

        for (const reqItem of chunk) {
          if (!seenInChunk.has(reqItem.skuId) && !result.has(reqItem.skuId)) {
            result.set(reqItem.skuId, {
              skuId: reqItem.skuId,
              available: false,
              sellingPriceCents: 0,
              sellerId: reqItem.sellerId,
            });
          }
        }
      } catch {
        // Falha pontual de um bloco não invalida os demais
      }
    };

    const BATCH_CONCURRENCY = 3;
    for (let i = 0; i < chunks.length; i += BATCH_CONCURRENCY) {
      await Promise.all(chunks.slice(i, i + BATCH_CONCURRENCY).map((chunk) => simulateChunk(chunk)));
    }

    return anySuccess ? result : null;
  }

  cartLink(items: CartItemInput[]): string {
    if (items.length === 0) return `${this.checkoutBaseUrl}/checkout/#/cart`;
    const qs = items
      .map(
        (i) =>
          `sku=${encodeURIComponent(i.skuId)}&qty=${encodeURIComponent(String(i.qty))}&seller=${encodeURIComponent(i.sellerId)}`
      )
      .join('&');
    return `${this.checkoutBaseUrl}/checkout/cart/add?${qs}&sc=${encodeURIComponent(this.sc)}`;
  }
}
