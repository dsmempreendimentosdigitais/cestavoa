import { createHmac } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import type { StoreConfig } from '@cestavoa/shared';
import type { StoreAdapter } from '@cestavoa/adapters';
import { createApp } from './app.js';
import { InMemoryCache } from './lib/cache.js';
import { InMemoryRepository } from './lib/repository.js';
import type { EmailMessage, EmailSender } from './services/email.js';
import { runEmailDripBatch } from './services/drip.js';
import type { MercadoPagoGateway, MpPaymentInput, MpPaymentResult } from './services/mercadopago.js';

function createMockAdapterFactory(): (store: StoreConfig) => StoreAdapter {
  return (store) => ({
    async getRegionId() {
      return `reg-${store.id}`;
    },
    async search(query) {
      const q = query.toLowerCase();
      if (q.includes('leite')) {
        const prices: Record<string, { italac: number; itambe: number }> = {
          atacadao: { italac: 459, itambe: 529 },
          apoio: { italac: 489, itambe: 599 },
          supernosso: { italac: 549, itambe: 619 },
        };
        const p = prices[store.id] ?? { italac: 500, itambe: 600 };
        return [
          {
            skuId: `${store.id}-leite-italac`,
            productId: 'p1',
            sellerId: '1',
            name: 'Leite Longa Vida Italac Integral 1L',
            brand: 'Italac',
            unitPriceCents: p.italac,
            effectivePriceCents: p.italac,
            measurementUnit: 'un',
            unitMultiplier: 1,
            imageUrl: '',
            available: true,
          },
          {
            skuId: `${store.id}-leite-itambe`,
            productId: 'p2',
            sellerId: '1',
            name: 'Leite UHT Integral Itambé 1L',
            brand: 'Itambé',
            unitPriceCents: p.itambe,
            effectivePriceCents: p.itambe,
            measurementUnit: 'un',
            unitMultiplier: 1,
            imageUrl: '',
            available: true,
          },
        ];
      }
      return [];
    },
    cartLink(items) {
      return `${store.checkoutBaseUrl}/checkout/cart/add?` +
        items.map((i) => `sku=${i.skuId}&qty=${i.qty}&seller=${i.sellerId}`).join('&') +
        '&sc=1';
    },
  });
}

test('POST /v1/match compara 3 mercados, gera link curto /r/:code e permite troca de marca', async () => {
  const repo = new InMemoryRepository();
  const app = createApp({
    repo,
    cache: new InMemoryCache(),
    adapterFactory: createMockAdapterFactory(),
    publicBaseUrl: 'http://localhost:3001',
    delayMs: 0,
  });

  const matchRes = await app.request('/v1/match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cep: '30130-010',
      rawText: '5 caixas de leite integral',
    }),
  });

  assert.equal(matchRes.status, 200);
  const data = (await matchRes.json()) as any;
  assert.equal(data.stores.length, 3);
  assert.equal(data.cheapestStoreId, 'atacadao');
  assert.equal(data.stores[0].totalCents, 459 * 5);
  assert.equal(data.savingsCents, (549 - 459) * 5);
  assert.ok(data.stores[0].rawCartUrl.startsWith('https://secure.atacadao.com.br/checkout/cart/add?'));

  const shortCode = data.stores[0].shortCartUrl.split('/r/')[1];
  const redir = await app.request(`/r/${shortCode}`);
  assert.equal(redir.status, 302);
  assert.ok(redir.headers.get('location')?.includes('secure.atacadao.com.br'));

  // Troca marca no Atacadão de Italac para Itambé
  const swapRes = await app.request('/v1/match/swap-brand', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      comparisonId: data.comparisonId,
      storeId: 'atacadao',
      itemId: data.items[0].id,
      skuId: 'atacadao-leite-itambe',
    }),
  });
  assert.equal(swapRes.status, 200);
  const swapped = (await swapRes.json()) as any;
  const atacadaoAfter = swapped.stores.find((s: any) => s.storeId === 'atacadao');
  assert.equal(atacadaoAfter.totalCents, 529 * 5);
});

test('POST /v1/webhooks/whatsapp valida HMAC X-Hub-Signature-256 e deduplica message.id', async () => {
  const sent: Array<{ to: string; body: string }> = [];
  const secret = 'segredo-teste-meta';
  const app = createApp({
    repo: new InMemoryRepository(),
    cache: new InMemoryCache(),
    adapterFactory: createMockAdapterFactory(),
    delayMs: 0,
    waAppSecret: secret,
    waSender: async (to, body) => {
      sent.push({ to, body });
    },
  });

  const payload = JSON.stringify({
    entry: [
      {
        changes: [
          {
            value: {
              messages: [{ id: 'wamid.123', from: '5531999990000', type: 'text', text: { body: '30130-010' } }],
            },
          },
        ],
      },
    ],
  });

  // Assinatura inválida deve dar 401
  const badRes = await app.request('/v1/webhooks/whatsapp', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-hub-signature-256': 'sha256=deadbeef',
    },
    body: payload,
  });
  assert.equal(badRes.status, 401);

  // Assinatura válida
  const sig = 'sha256=' + createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
  const ok1 = await app.request('/v1/webhooks/whatsapp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': sig },
    body: payload,
  });
  assert.equal(ok1.status, 200);

  // Reenvio duplicado do mesmo message.id deve ser ignorado
  const ok2 = await app.request('/v1/webhooks/whatsapp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': sig },
    body: payload,
  });
  assert.equal(ok2.status, 200);
  assert.equal(sent.length, 1);
  assert.ok(sent[0].body.includes('CEP 30130010 salvo'));
});

test('calcula economia nos itens em comum quando há cobertura parcial (ex.: 2/2 vs 1/2)', async () => {
  const app = createApp({
    repo: new InMemoryRepository(),
    cache: new InMemoryCache(),
    delayMs: 0,
    adapterFactory: (store) => ({
      async getRegionId() {
        return `reg-${store.id}`;
      },
      async search(query) {
        const q = query.toLowerCase();
        if (q.includes('leite')) {
          const price = store.id === 'atacadao' ? 450 : 600;
          return [
            {
              skuId: `${store.id}-leite`,
              productId: 'p1',
              sellerId: '1',
              name: 'Leite Integral 1L',
              brand: 'Italac',
              unitPriceCents: price,
              effectivePriceCents: price,
              measurementUnit: 'un',
              unitMultiplier: 1,
              imageUrl: '',
              available: true,
            },
          ];
        }
        // Apenas Super Nosso encontra banana
        if (q.includes('banana') && store.id === 'supernosso') {
          return [
            {
              skuId: 'sn-banana',
              productId: 'p2',
              sellerId: '1',
              name: 'Banana Prata 1kg',
              brand: 'SN',
              unitPriceCents: 799,
              effectivePriceCents: 799,
              measurementUnit: 'kg',
              unitMultiplier: 1,
              imageUrl: '',
              available: true,
            },
          ];
        }
        return [];
      },
      cartLink() {
        return `${store.checkoutBaseUrl}/checkout/cart/add`;
      },
    }),
  });

  const res = await app.request('/v1/match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cep: '30130-010',
      rawText: '5 caixas de leite integral\n1kg banana prata',
    }),
  });

  assert.equal(res.status, 200);
  const data = (await res.json()) as any;
  assert.equal(data.savingsBasis, 'common_items');
  assert.equal(data.commonItemsCount, 1);
  assert.equal(data.savingsCents, (600 - 450) * 5);
  assert.equal(data.savingsPercent, 25);
});

test('em lista de 6 itens, mercado com 5/6 mais barato (R$ 106,83) fica em 1º sobre 6/6 (R$ 132,89)', async () => {
  const namesByKey: Record<string, string> = {
    leite: 'Leite Integral 1L',
    arroz: 'Arroz Branco 5kg',
    feijao: 'Feijao Carioca 1kg',
    banana: 'Banana Prata 1kg',
    cafe: 'Cafe 500g',
    azeite: 'Azeite Extra Virgem 500ml',
  };
  const pricesSN: Record<string, number> = {
    leite: 619,
    arroz: 2299,
    feijao: 799,
    banana: 799,
    cafe: 2599,
    azeite: 2899,
  };
  const pricesAt: Record<string, number | null> = {
    leite: 459,
    arroz: 2490,
    feijao: 659,
    banana: null, // faltante
    cafe: 1890,
    azeite: 2690,
  };

  const app = createApp({
    repo: new InMemoryRepository(),
    cache: new InMemoryCache(),
    delayMs: 0,
    adapterFactory: (store) => ({
      async getRegionId() {
        return `reg-${store.id}`;
      },
      async search(query) {
        if (store.id === 'apoio') return [];
        const q = query.toLowerCase();
        const key = Object.keys(pricesSN).find((k) => q.includes(k));
        if (!key) return [];
        const price = store.id === 'atacadao' ? pricesAt[key] : pricesSN[key];
        if (price === null || price === undefined) return [];
        return [
          {
            skuId: `${store.id}-${key}`,
            productId: `p-${key}`,
            sellerId: '1',
            name: namesByKey[key],
            brand: 'Marca',
            unitPriceCents: price,
            effectivePriceCents: price,
            measurementUnit: 'un',
            unitMultiplier: 1,
            imageUrl: '',
            available: true,
          },
        ];
      },
      cartLink() {
        return `${store.checkoutBaseUrl}/checkout/cart/add`;
      },
    }),
  });

  const res = await app.request('/v1/match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cep: '30840-190',
      rawText:
        '5 caixas de leite integral\n1 arroz branco 5kg\n2 feijao carioca 1kg\n1kg banana prata\n1 cafe 500g\n1 azeite extra virgem 500ml',
    }),
  });

  assert.equal(res.status, 200);
  const data = (await res.json()) as any;
  assert.equal(data.stores[0].storeId, 'atacadao');
  assert.equal(data.stores[0].matchedCount, 5);
  assert.equal(data.stores[0].totalCents, 10683);
  assert.equal(data.stores[1].storeId, 'supernosso');
  assert.equal(data.stores[1].totalCents, 13289);
  assert.equal(data.savingsBasis, 'common_items');
  assert.equal(data.commonItemsCount, 5);
  assert.equal(data.savingsCents, 1807);
});

test('substitui automaticamente item sem estoque na simulação por alternativa disponível', async () => {
  const app = createApp({
    repo: new InMemoryRepository(),
    cache: new InMemoryCache(),
    delayMs: 0,
    adapterFactory: (store) => ({
      async getRegionId() {
        return `reg-${store.id}`;
      },
      async search() {
        if (store.id !== 'apoio') return [];
        return [
          {
            skuId: '15275',
            productId: 'p1',
            sellerId: '1',
            name: 'Leite Longa Vida Ita Integral 1L',
            brand: 'Ita',
            unitPriceCents: 419,
            effectivePriceCents: 419,
            measurementUnit: 'un',
            unitMultiplier: 1,
            imageUrl: '',
            available: true,
          },
          {
            skuId: '15296',
            productId: 'p2',
            sellerId: '1',
            name: 'Leite UHT Integral Itambé 1L',
            brand: 'Itambé',
            unitPriceCents: 599,
            effectivePriceCents: 599,
            measurementUnit: 'un',
            unitMultiplier: 1,
            imageUrl: '',
            available: true,
          },
        ];
      },
      async simulate() {
        return new Map([
          ['15275', { skuId: '15275', available: false, sellingPriceCents: 0, sellerId: '1' }],
          ['15296', { skuId: '15296', available: true, sellingPriceCents: 589, sellerId: '1' }],
        ]);
      },
      cartLink(items) {
        return (
          `${store.checkoutBaseUrl}/checkout/cart/add?` +
          items.map((i) => `sku=${i.skuId}&qty=${i.qty}&seller=${i.sellerId}`).join('&') +
          `&sc=${store.salesChannel}`
        );
      },
    }),
  });

  const res = await app.request('/v1/match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cep: '30840-190',
      rawText: '5 caixas de leite integral',
    }),
  });

  assert.equal(res.status, 200);
  const data = (await res.json()) as any;
  const apoio = data.stores.find((s: any) => s.storeId === 'apoio');
  assert.equal(apoio.matchedCount, 1);
  assert.equal(apoio.matched[0].selected.skuId, '15296');
  assert.equal(apoio.totalCents, 589 * 5);
  assert.ok(apoio.rawCartUrl.includes('sku=15296') && apoio.rawCartUrl.endsWith('&sc=5'));
});

test('POST /v1/match/stream envia eventos SSE progress e result com comparação válida', async () => {
  const app = createApp({
    repo: new InMemoryRepository(),
    cache: new InMemoryCache(),
    adapterFactory: createMockAdapterFactory(),
    delayMs: 0,
  });

  const res = await app.request('/v1/match/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cep: '30130-010',
      rawText: '5 caixas de leite integral',
    }),
  });

  assert.equal(res.status, 200);
  const sseText = await res.text();
  assert.ok(sseText.includes('event: progress'));
  assert.ok(sseText.includes('event: result'));
  const resultMatch = sseText.match(/event: result\s+data: (.+)/);
  assert.ok(resultMatch?.[1]);
  const parsedResult = JSON.parse(resultMatch[1]) as any;
  assert.equal(parsedResult.stores.length, 3);
  assert.equal(parsedResult.cheapestStoreId, 'atacadao');
});

test('calcula estimatedFullCents, splitRecommendation em 2 mercados e permite selecionar suggestion', async () => {
  const app = createApp({
    repo: new InMemoryRepository(),
    cache: new InMemoryCache(),
    delayMs: 0,
    adapterFactory: (store) => ({
      async getRegionId() {
        return `reg-${store.id}`;
      },
      async search(query) {
        const q = query.toLowerCase();
        if (store.id === 'apoio') return [];
        if (q.includes('leite')) {
          const price = store.id === 'atacadao' ? 300 : 1100;
          return [
            {
              skuId: `${store.id}-leite`,
              productId: 'p1',
              sellerId: '1',
              name: 'Leite Integral 1L',
              brand: 'Italac',
              unitPriceCents: price,
              effectivePriceCents: price,
              measurementUnit: 'un',
              unitMultiplier: 1,
              imageUrl: '',
              available: true,
            },
          ];
        }
        if (q.includes('cafe')) {
          const price = store.id === 'supernosso' ? 1200 : 3500;
          return [
            {
              skuId: `${store.id}-cafe`,
              productId: 'p2',
              sellerId: '1',
              name: 'Cafe 500g',
              brand: '3 Coracoes',
              unitPriceCents: price,
              effectivePriceCents: price,
              measurementUnit: 'un',
              unitMultiplier: 1,
              imageUrl: '',
              available: true,
            },
          ];
        }
        if (q.includes('farinha') || q.includes('amendoa')) {
          if (store.id === 'atacadao') {
            return [
              {
                skuId: 'at-farinha-sug',
                productId: 'p3',
                sellerId: '1',
                name: 'Farinha Especial Mix 200g',
                brand: 'Mix',
                unitPriceCents: 1500,
                effectivePriceCents: 1500,
                measurementUnit: 'un',
                unitMultiplier: 1,
                imageUrl: '',
                available: true,
              },
            ];
          }
          return [
            {
              skuId: 'sn-farinha',
              productId: 'p3',
              sellerId: '1',
              name: 'Farinha de Amendoa Rara Gourmet 200g',
              brand: 'Native',
              unitPriceCents: 2000,
              effectivePriceCents: 2000,
              measurementUnit: 'un',
              unitMultiplier: 1,
              imageUrl: '',
              available: true,
            },
          ];
        }
        return [];
      },
      cartLink(items) {
        return (
          `${store.checkoutBaseUrl}/checkout/cart/add?` +
          items.map((i) => `sku=${i.skuId}&qty=${i.qty}&seller=${i.sellerId}`).join('&') +
          `&sc=${store.salesChannel}`
        );
      },
    }),
  });

  const res = await app.request('/v1/match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cep: '30130-010',
      rawText: '5 caixas de leite integral\n2 cafe 500g\nfarinha de amendoa rara gourmet',
    }),
  });

  assert.equal(res.status, 200);
  const data = (await res.json()) as any;
  const at = data.stores.find((s: any) => s.storeId === 'atacadao');
  assert.equal(at.matchedCount, 2);
  assert.equal(at.missingEstimatedCents, 2000);
  assert.equal(at.missingFallbackStoreName, 'Super Nosso');
  assert.equal(at.estimatedFullCents, at.totalCents + 2000);

  assert.ok(data.splitRecommendation);
  assert.equal(data.splitRecommendation.coveredCount, 3);
  assert.equal(data.splitRecommendation.legs.length, 2);
  assert.ok(data.splitRecommendation.netSavingsWithShippingCents > 0);
  assert.equal(data.splitRecommendation.worthIt, true);

  // Seleciona manualmente a suggestion no Atacadão
  const missingItem = data.items[2];
  const swapRes = await app.request('/v1/match/swap-brand', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      comparisonId: data.comparisonId,
      storeId: 'atacadao',
      itemId: missingItem.id,
      skuId: 'at-farinha-sug',
    }),
  });
  assert.equal(swapRes.status, 200);
  const swapped = (await swapRes.json()) as any;
  const atAfter = swapped.stores.find((s: any) => s.storeId === 'atacadao');
  assert.equal(atAfter.matchedCount, 3);
  assert.equal(atAfter.missingEstimatedCents, 0);
});

test('POST /v1/match/search-brand encontra Café 3 Corações sob demanda e permite troca de marca', async () => {
  const app = createApp({
    repo: new InMemoryRepository(),
    cache: new InMemoryCache(),
    delayMs: 0,
    adapterFactory: (store) => ({
      async getRegionId() {
        return `reg-${store.id}`;
      },
      async search(query) {
        const q = query.toLowerCase();
        if (q.includes('3 corac') || q.includes('3 coraç')) {
          return [
            {
              skuId: `${store.id}-3c`,
              productId: 'p-3c',
              sellerId: '1',
              name: 'Café Torrado e Moído Tradicional 3 Corações 500g',
              brand: '3 Corações',
              unitPriceCents: 2690,
              effectivePriceCents: 2690,
              measurementUnit: 'un',
              unitMultiplier: 1,
              imageUrl: '',
              available: true,
            },
          ];
        }
        if (q.includes('cafe')) {
          return [
            {
              skuId: `${store.id}-uniao`,
              productId: 'p-uniao',
              sellerId: '1',
              name: 'Café Torrado e Moído União 500g',
              brand: 'União',
              unitPriceCents: 1790,
              effectivePriceCents: 1790,
              measurementUnit: 'un',
              unitMultiplier: 1,
              imageUrl: '',
              available: true,
            },
          ];
        }
        return [];
      },
      cartLink(items) {
        return `${store.checkoutBaseUrl}/checkout/cart/add?items=${items.length}`;
      },
    }),
  });

  const matchRes = await app.request('/v1/match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-cestavoa-client': 'brand-user' },
    body: JSON.stringify({ cep: '30130-010', rawText: '1 cafe 500g' }),
  });
  assert.equal(matchRes.status, 200);
  const comp = (await matchRes.json()) as any;
  const itemId = comp.items[0].id;

  const searchRes = await app.request('/v1/match/search-brand', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      comparisonId: comp.comparisonId,
      storeId: 'supernosso',
      itemId,
      query: '3 corações',
    }),
  });
  assert.equal(searchRes.status, 200);
  const searchData = (await searchRes.json()) as any;
  assert.ok(searchData.candidates.some((c: any) => c.skuId === 'supernosso-3c'));

  const swapRes = await app.request('/v1/match/swap-brand', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      comparisonId: comp.comparisonId,
      storeId: 'supernosso',
      itemId,
      skuId: 'supernosso-3c',
    }),
  });
  assert.equal(swapRes.status, 200);
  const swapped = (await swapRes.json()) as any;
  const sn = swapped.stores.find((s: any) => s.storeId === 'supernosso');
  assert.equal(sn.matched[0].selected.skuId, 'supernosso-3c');
});

test('Fase C: plano gratuito permite 10 itens e 2 comparações/mês, bloqueia 3ª ou >10 itens e libera após trial 7 dias', async () => {
  const app = createApp({
    repo: new InMemoryRepository(),
    cache: new InMemoryCache(),
    adapterFactory: createMockAdapterFactory(),
    delayMs: 0,
  });

  const clientHeaders = {
    'Content-Type': 'application/json',
    'x-cestavoa-client': 'quota-client-1',
    'x-forwarded-for': '177.10.20.30',
  };

  // Lista com 11 itens no gratuito -> 402 ITEM_LIMIT (sem consumir cota mensal)
  const elevenItems = Array.from({ length: 11 }, (_, i) => `1 cafe ${i + 1} 500g`).join('\n');
  const blockedItemsRes = await app.request('/v1/match', {
    method: 'POST',
    headers: clientHeaders,
    body: JSON.stringify({ cep: '30130-010', rawText: elevenItems }),
  });
  assert.equal(blockedItemsRes.status, 402);
  const blockedItemsBody = (await blockedItemsRes.json()) as any;
  assert.equal(blockedItemsBody.code, 'QUOTA_EXCEEDED');
  assert.equal(blockedItemsBody.reason, 'ITEM_LIMIT');

  // 1ª comparação válida no mês
  const r1 = await app.request('/v1/match', {
    method: 'POST',
    headers: clientHeaders,
    body: JSON.stringify({ cep: '30130-010', rawText: '5 caixas de leite integral' }),
  });
  assert.equal(r1.status, 200);
  const d1 = (await r1.json()) as any;
  assert.equal(d1.accountStatus.comparisonsUsedThisMonth, 1);

  // Troca de marca NÃO consome cota
  const sn = d1.stores.find((s: any) => s.storeId === 'supernosso');
  if (sn?.matched?.[0]?.alternatives?.[0]) {
    const swapRes = await app.request('/v1/match/swap-brand', {
      method: 'POST',
      headers: clientHeaders,
      body: JSON.stringify({
        comparisonId: d1.comparisonId,
        storeId: 'supernosso',
        itemId: sn.matched[0].item.id,
        skuId: sn.matched[0].alternatives[0].skuId,
      }),
    });
    assert.equal(swapRes.status, 200);
  }

  // 2ª comparação válida no mês (mesmo trocando clientId no mesmo IP, continua protegido!)
  const r2 = await app.request('/v1/match', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-cestavoa-client': 'quota-client-incognito',
      'x-forwarded-for': '177.10.20.30',
    },
    body: JSON.stringify({ cep: '30130-010', rawText: '1 cafe 500g' }),
  });
  assert.equal(r2.status, 200);

  // 3ª comparação no mesmo mês/IP -> 402 MONTHLY_LIMIT
  const r3 = await app.request('/v1/match', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-cestavoa-client': 'quota-client-incognito-2',
      'x-forwarded-for': '177.10.20.30',
    },
    body: JSON.stringify({ cep: '30130-010', rawText: '1 arroz branco 5kg' }),
  });
  assert.equal(r3.status, 402);
  const d3 = (await r3.json()) as any;
  assert.equal(d3.reason, 'MONTHLY_LIMIT');

  // Ativa 7 dias grátis com e-mail -> libera 11+ itens e comparações ilimitadas
  const trialRes = await app.request('/v1/account/trial', {
    method: 'POST',
    headers: clientHeaders,
    body: JSON.stringify({ email: 'maria@bh.com.br' }),
  });
  assert.equal(trialRes.status, 200);
  const trialBody = (await trialRes.json()) as any;
  assert.equal(trialBody.alreadyUsed, false);
  assert.equal(trialBody.status.plan, 'trial');
  assert.equal(trialBody.status.hasFullAccess, true);

  // Tentar reativar trial no mesmo e-mail -> alreadyUsed: true
  const trialAgain = await app.request('/v1/account/trial', {
    method: 'POST',
    headers: clientHeaders,
    body: JSON.stringify({ email: 'maria@bh.com.br' }),
  });
  assert.equal(trialAgain.status, 200);
  assert.equal(((await trialAgain.json()) as any).alreadyUsed, true);

  // Lista com 11 itens agora passa com o trial ativo
  const unlockedRes = await app.request('/v1/match', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-cestavoa-client': 'quota-client-1',
      'x-cestavoa-email': 'maria@bh.com.br',
      'x-forwarded-for': '177.10.20.30',
    },
    body: JSON.stringify({ cep: '30130-010', rawText: elevenItems }),
  });
  assert.equal(unlockedRes.status, 200);

  // Registra intenção de upgrade (Pro / Pix)
  const intentRes = await app.request('/v1/account/upgrade-intent', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-cestavoa-email': 'maria@bh.com.br',
    },
    body: JSON.stringify({ planChoice: 'pix_single', estimatedSavingsCents: 4500 }),
  });
  assert.equal(intentRes.status, 200);
  assert.equal(((await intentRes.json()) as any).ok, true);
});

function createMockEmailSender(): { sender: EmailSender; sent: EmailMessage[] } {
  const sent: EmailMessage[] = [];
  return {
    sent,
    sender: {
      isConfigured: () => true,
      async send(msg) {
        sent.push(msg);
        return { ok: true, id: `mock-${sent.length}` };
      },
    },
  };
}

test('Login OTP por e-mail ativa 7 dias grátis, cria sessão e envia boas-vindas (D0)', async () => {
  const { sender, sent } = createMockEmailSender();
  const repo = new InMemoryRepository();
  const app = createApp({
    repo,
    cache: new InMemoryCache(),
    adapterFactory: createMockAdapterFactory(),
    emailSender: sender,
    publicBaseUrl: 'https://api.cestavoa.com.br',
    webBaseUrl: 'https://cestavoa.com.br',
    delayMs: 0,
  });

  const reqRes = await app.request('/v1/auth/request-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'samuel.mc85@gmail.com', marketingOptIn: true }),
  });
  assert.equal(reqRes.status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'samuel.mc85@gmail.com');

  const codeMatch = sent[0].text.match(/\b(\d{6})\b/);
  assert.ok(codeMatch?.[1]);
  const otpCode = codeMatch[1];

  // Código errado -> 400
  const wrongRes = await app.request('/v1/auth/verify-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'samuel.mc85@gmail.com', code: '000000' }),
  });
  assert.equal(wrongRes.status, 400);

  // Código certo -> 200, sessão criada, trial ativado e e-mail D0 disparado
  const verifyRes = await app.request('/v1/auth/verify-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-cestavoa-client': 'anon-123' },
    body: JSON.stringify({ email: 'samuel.mc85@gmail.com', code: otpCode }),
  });
  assert.equal(verifyRes.status, 200);
  const verifyBody = (await verifyRes.json()) as any;
  assert.equal(verifyBody.ok, true);
  assert.ok(verifyBody.sessionToken);
  assert.equal(verifyBody.trialJustActivated, true);
  assert.equal(verifyBody.status.authenticated, true);
  assert.equal(verifyBody.status.emailVerified, true);
  assert.equal(verifyBody.status.marketingOptIn, true);
  assert.equal(verifyBody.status.plan, 'trial');

  // E-mail D0 de boas-vindas enviado com cabeçalhos List-Unsubscribe (RFC 8058)
  assert.equal(sent.length, 2);
  assert.ok(sent[1].subject.includes('Cestavoa') && sent[1].subject.includes('7 dias'));
  assert.ok(sent[1].html.includes('/v1/email/unsubscribe?token='));
  assert.ok(sent[1].headers?.['List-Unsubscribe']?.includes('/v1/email/unsubscribe?token='));
  assert.equal(sent[1].headers?.['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');

  // Sessão autentica GET /v1/account/status mesmo sem enviar e-mail no header
  const statusRes = await app.request('/v1/account/status', {
    headers: { 'x-cestavoa-session': verifyBody.sessionToken },
  });
  assert.equal(statusRes.status, 200);
  const statusBody = (await statusRes.json()) as any;
  assert.equal(statusBody.status.email, 'samuel.mc85@gmail.com');
  assert.equal(statusBody.status.plan, 'trial');

  // Logout invalida sessão
  await app.request('/v1/auth/logout', {
    method: 'POST',
    headers: { 'x-cestavoa-session': verifyBody.sessionToken },
  });
  assert.equal(await repo.getAuthSession(verifyBody.sessionToken), null);
});

test('GET /v1/email/unsubscribe remove opt-in LGPD e POST /v1/cron/email-drip respeita régua D3/D5/D7/semanal sem duplicar', async () => {
  const { sender, sent } = createMockEmailSender();
  const repo = new InMemoryRepository();
  const app = createApp({
    repo,
    cache: new InMemoryCache(),
    emailSender: sender,
    cronSecret: 'segredo-teste',
    publicBaseUrl: 'https://api.cestavoa.com.br',
    webBaseUrl: 'https://cestavoa.com.br',
  });

  // Cria conta verificada via método do repositório simulando trial iniciado em D0
  const { account } = await repo.markEmailVerifiedAndOptIn('lead@bh.com.br', true);
  assert.ok(account.unsubscribeToken);
  const startMs = new Date(account.trialStartedAt!).getTime();

  // Sem secret -> 401
  const unauthCron = await app.request('/v1/cron/email-drip', { method: 'POST' });
  assert.equal(unauthCron.status, 401);

  // Secret correto no D0 -> nada enviado (D0 já é imediato)
  const day0Cron = await app.request('/v1/cron/email-drip', {
    method: 'POST',
    headers: { 'x-cron-secret': 'segredo-teste' },
  });
  assert.equal(day0Cron.status, 200);
  assert.equal(((await day0Cron.json()) as any).sent, 0);

  // Simula Dia 3 -> envia trial_d3 e deduplica se rodar de novo no Dia 3
  const d3Summary = await runEmailDripBatch({
    repo,
    emailSender: sender,
    publicBaseUrl: 'https://api.cestavoa.com.br',
    webBaseUrl: 'https://cestavoa.com.br',
    now: new Date(startMs + 3.5 * 24 * 60 * 60 * 1000),
  });
  assert.equal(d3Summary.sent, 1);
  assert.equal(d3Summary.details[0].campaignKey, 'trial_d3');

  const d3Repeat = await runEmailDripBatch({
    repo,
    emailSender: sender,
    publicBaseUrl: 'https://api.cestavoa.com.br',
    webBaseUrl: 'https://cestavoa.com.br',
    now: new Date(startMs + 4 * 24 * 60 * 60 * 1000),
  });
  assert.equal(d3Repeat.sent, 0);

  // Simula Dia 5 -> envia trial_d5
  const d5Summary = await runEmailDripBatch({
    repo,
    emailSender: sender,
    publicBaseUrl: 'https://api.cestavoa.com.br',
    webBaseUrl: 'https://cestavoa.com.br',
    now: new Date(startMs + 5.5 * 24 * 60 * 60 * 1000),
  });
  assert.equal(d5Summary.sent, 1);
  assert.equal(d5Summary.details[0].campaignKey, 'trial_d5');

  // Simula Dia 7 -> envia trial_d7 e em seguida semanal (para opt-in)
  const d7Summary = await runEmailDripBatch({
    repo,
    emailSender: sender,
    publicBaseUrl: 'https://api.cestavoa.com.br',
    webBaseUrl: 'https://cestavoa.com.br',
    now: new Date(startMs + 7.2 * 24 * 60 * 60 * 1000),
  });
  assert.equal(d7Summary.sent, 1);
  assert.equal(d7Summary.details[0].campaignKey, 'trial_d7');

  const weeklySummary = await runEmailDripBatch({
    repo,
    emailSender: sender,
    publicBaseUrl: 'https://api.cestavoa.com.br',
    webBaseUrl: 'https://cestavoa.com.br',
    now: new Date(startMs + 7.3 * 24 * 60 * 60 * 1000),
  });
  assert.equal(weeklySummary.sent, 1);
  assert.ok(weeklySummary.details[0].campaignKey.startsWith('weekly_'));

  // Descadastro LGPD via link do rodapé e via POST One-Click (RFC 8058)
  const postUnsubRes = await app.request(
    `/v1/email/unsubscribe?token=${encodeURIComponent(account.unsubscribeToken!)}`,
    { method: 'POST' }
  );
  assert.equal(postUnsubRes.status, 200);
  assert.equal(((await postUnsubRes.json()) as any).ok, true);

  const unsubRes = await app.request(
    `/v1/email/unsubscribe?token=${encodeURIComponent(account.unsubscribeToken!)}`
  );
  assert.equal(unsubRes.status, 200);
  const html = await unsubRes.text();
  assert.ok(html.includes('Descadastro confirmado'));

  // Na semana seguinte não envia semanal porque opt-in virou false
  const nextWeekSummary = await runEmailDripBatch({
    repo,
    emailSender: sender,
    publicBaseUrl: 'https://api.cestavoa.com.br',
    webBaseUrl: 'https://cestavoa.com.br',
    now: new Date(startMs + 15 * 24 * 60 * 60 * 1000),
  });
  assert.equal(nextWeekSummary.sent, 0);
  assert.equal(sent.length, 4);
});

test('POST /v1/match/update-quantity recalcula preços, links de carrinho e split sem consumir cota mensal', async () => {
  const app = createApp({
    repo: new InMemoryRepository(),
    cache: new InMemoryCache(),
    adapterFactory: createMockAdapterFactory(),
    delayMs: 0,
  });

  const clientHeaders = {
    'Content-Type': 'application/json',
    'x-cestavoa-client': 'qty-edit-user',
  };

  const matchRes = await app.request('/v1/match', {
    method: 'POST',
    headers: clientHeaders,
    body: JSON.stringify({
      cep: '30130-010',
      rawText: '2 caixas de leite integral\n1 cafe 500g',
    }),
  });
  assert.equal(matchRes.status, 200);
  const initial = (await matchRes.json()) as any;
  assert.equal(initial.accountStatus.comparisonsUsedThisMonth, 1);

  const leiteItemId = initial.items[0].id;
  const atBefore = initial.stores.find((s: any) => s.storeId === 'atacadao');
  const leiteUnit = atBefore.matched[0].selected.effectivePriceCents;
  assert.equal(atBefore.matched[0].cartQuantity, 2);
  assert.equal(atBefore.matched[0].lineTotalCents, leiteUnit * 2);

  // Altera quantidade do leite de 2 -> 4
  const updRes = await app.request('/v1/match/update-quantity', {
    method: 'POST',
    headers: clientHeaders,
    body: JSON.stringify({
      comparisonId: initial.comparisonId,
      itemId: leiteItemId,
      quantity: 4,
    }),
  });
  assert.equal(updRes.status, 200);
  const updated = (await updRes.json()) as any;
  const atAfter = updated.stores.find((s: any) => s.storeId === 'atacadao');
  const leiteRowAfter = atAfter.matched.find((m: any) => m.item.id === leiteItemId);
  assert.equal(leiteRowAfter.item.quantity, 4);
  assert.equal(leiteRowAfter.cartQuantity, 4);
  assert.equal(leiteRowAfter.lineTotalCents, leiteUnit * 4);
  assert.ok(atAfter.rawCartUrl.includes('qty=4'));

  // Cota mensal NÃO foi consumida pela edição de quantidade
  const statusRes = await app.request('/v1/account/status', { headers: clientHeaders });
  assert.equal(statusRes.status, 200);
  const statusBody = (await statusRes.json()) as any;
  assert.equal(statusBody.status.comparisonsUsedThisMonth, 1);
});

test('Avaliações com estrelas, Suporte e Painel Admin (/admin) com login/senha e e-mail de avaliação', async () => {
  const { sender, sent } = createMockEmailSender();
  const repo = new InMemoryRepository();
  const app = createApp({
    repo,
    cache: new InMemoryCache(),
    adapterFactory: createMockAdapterFactory(),
    emailSender: sender,
    adminEmail: 'cestavoa@gmail.com',
    adminPassword: 'SenhaForteAdmin123',
    supportEmail: 'cestavoa@gmail.com',
    googleReviewUrl: 'https://g.page/r/cestavoa-test/review',
    publicBaseUrl: 'https://api.cestavoa.com.br',
    webBaseUrl: 'https://cestavoa.com.br',
    delayMs: 0,
  });

  // 1. Visita anônima registrada
  const visitRes = await app.request('/v1/analytics/visit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-cestavoa-client': 'vis-1' },
    body: JSON.stringify({ path: '/', referrer: 'https://instagram.com' }),
  });
  assert.equal(visitRes.status, 200);

  // 2. Avaliação exige login -> 401 sem sessão
  const anonReview = await app.request('/v1/reviews', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rating: 5, comment: 'Excelente' }),
  });
  assert.equal(anonReview.status, 401);

  // 3. Autentica via OTP
  await app.request('/v1/auth/request-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'cliente.bh@gmail.com', marketingOptIn: true }),
  });
  const otp = sent[0].text.match(/\b(\d{6})\b/)![1];
  const verifyRes = await app.request('/v1/auth/verify-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'cliente.bh@gmail.com', code: otp }),
  });
  const { sessionToken } = (await verifyRes.json()) as any;

  // Usuário autenticado envia avaliação 5 estrelas
  const reviewRes = await app.request('/v1/reviews', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-cestavoa-session': sessionToken },
    body: JSON.stringify({
      authorName: 'Carla - Savassi',
      rating: 5,
      comment: 'Economizei R$ 42 na compra da semana!',
    }),
  });
  assert.equal(reviewRes.status, 201);
  const reviewBody = (await reviewRes.json()) as any;
  assert.equal(reviewBody.review.rating, 5);

  const listReviews = await (await app.request('/v1/reviews')).json() as any;
  assert.equal(listReviews.total, 1);
  assert.equal(listReviews.averageRating, 5);

  // 4. Fale Conosco envia para painel e notifica suporte
  const sentBeforeSupport = sent.length;
  const supRes = await app.request('/v1/support', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'cliente.bh@gmail.com',
      name: 'Carla',
      category: 'sugestao',
      message: 'Incluir Verdemar em breve por favor.',
    }),
  });
  assert.equal(supRes.status, 200);
  const supBody = (await supRes.json()) as any;
  assert.equal(sent.length, sentBeforeSupport + 1);
  assert.equal(sent[sent.length - 1].to, 'cestavoa@gmail.com');
  assert.equal(sent[sent.length - 1].replyTo, 'cliente.bh@gmail.com');

  // 5. Painel Admin: bloqueia senha errada (401), aceita correta e retorna métricas
  const badAdmin = await app.request('/v1/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'cestavoa@gmail.com', password: 'errada' }),
  });
  assert.equal(badAdmin.status, 401);

  const okAdmin = await app.request('/v1/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'cestavoa@gmail.com', password: 'SenhaForteAdmin123' }),
  });
  assert.equal(okAdmin.status, 200);
  const adminToken = ((await okAdmin.json()) as any).token;

  const dashUnauth = await app.request('/v1/admin/dashboard');
  assert.equal(dashUnauth.status, 401);

  const dashRes = await app.request('/v1/admin/dashboard', {
    headers: { 'x-admin-token': adminToken },
  });
  assert.equal(dashRes.status, 200);
  const dash = ((await dashRes.json()) as any).metrics;
  assert.equal(dash.visits.total, 1);
  assert.equal(dash.reviews.total, 1);
  assert.equal(dash.support.openCount, 1);
  assert.equal(dash.accounts.verifiedEmails, 1);

  // Admin resolve mensagem de suporte e oculta avaliação
  const resSup = await app.request(`/v1/admin/support/${supBody.id}/resolve`, {
    method: 'POST',
    headers: { 'x-admin-token': adminToken },
  });
  assert.equal(resSup.status, 200);

  const togRev = await app.request(`/v1/admin/reviews/${reviewBody.review.id}/toggle`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-token': adminToken },
    body: JSON.stringify({ approved: false }),
  });
  assert.equal(togRev.status, 200);

  const listAfterHide = await (await app.request('/v1/reviews')).json() as any;
  assert.equal(listAfterHide.total, 0);

  // 6. Régua dispara review_request após 2 dias quando o usuário já comparou >= 1 lista
  await repo.recordComparisonUsage('email:cliente.bh@gmail.com', '2026-12', 3200);
  const acc = await repo.getOrCreateAccount('email:cliente.bh@gmail.com');
  const startMs = new Date(acc.trialStartedAt!).getTime();
  const dripSummary = await runEmailDripBatch({
    repo,
    emailSender: sender,
    publicBaseUrl: 'https://api.cestavoa.com.br',
    webBaseUrl: 'https://cestavoa.com.br',
    googleReviewUrl: 'https://g.page/r/cestavoa-test/review',
    now: new Date(startMs + 2.2 * 24 * 60 * 60 * 1000),
  });
  assert.equal(dripSummary.sent, 1);
  assert.equal(dripSummary.details[0].campaignKey, 'review_request');
  assert.ok(sent[sent.length - 1].html.includes('https://g.page/r/cestavoa-test/review'));
});

test('Bloqueia segunda solicitação de 7 dias grátis para e-mail já cadastrado e libera login via código', async () => {
  const { sender, sent } = createMockEmailSender();
  const repo = new InMemoryRepository();
  const app = createApp({
    repo,
    cache: new InMemoryCache(),
    adapterFactory: createMockAdapterFactory(),
    emailSender: sender,
    publicBaseUrl: 'https://api.cestavoa.com.br',
    webBaseUrl: 'https://cestavoa.com.br',
    delayMs: 0,
  });

  // 1. Primeira ativação dos 7 dias grátis com intent: 'trial'
  const firstReq = await app.request('/v1/auth/request-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'samuel.mc85@gmail.com',
      marketingOptIn: true,
      intent: 'trial',
    }),
  });
  assert.equal(firstReq.status, 200);
  const firstCode = sent[0].text.match(/\b(\d{6})\b/)![1];

  const firstVerify = await app.request('/v1/auth/verify-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'samuel.mc85@gmail.com', code: firstCode }),
  });
  assert.equal(firstVerify.status, 200);
  const firstVerifyBody = (await firstVerify.json()) as any;
  assert.equal(firstVerifyBody.trialJustActivated, true);
  assert.equal(firstVerifyBody.alreadyUsed, false);
  const originalTrialEndsAt = firstVerifyBody.status.trialEndsAt;
  assert.ok(originalTrialEndsAt);

  // OTP + D0 boas-vindas
  const emailsBeforeRepeat = sent.length;
  assert.equal(emailsBeforeRepeat, 2);

  // Faz logout
  await app.request('/v1/auth/logout', {
    method: 'POST',
    headers: { 'x-cestavoa-session': firstVerifyBody.sessionToken },
  });

  // 2. Tentativa de ativar 7 dias grátis novamente com o mesmo e-mail -> 409 ALREADY_REGISTERED e ZERO e-mails enviados
  const repeatTrialReq = await app.request('/v1/auth/request-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'samuel.mc85@gmail.com',
      marketingOptIn: true,
      intent: 'trial',
    }),
  });
  assert.equal(repeatTrialReq.status, 409);
  const repeatTrialBody = (await repeatTrialReq.json()) as any;
  assert.equal(repeatTrialBody.ok, false);
  assert.equal(repeatTrialBody.code, 'ALREADY_REGISTERED');
  assert.equal(repeatTrialBody.alreadyRegistered, true);
  assert.equal(repeatTrialBody.trialAlreadyUsed, true);
  assert.equal(repeatTrialBody.trialActive, true);
  assert.equal(sent.length, emailsBeforeRepeat);

  // 3. Solicitação de login para o mesmo e-mail -> 200 com assunto específico de login
  const loginReq = await app.request('/v1/auth/request-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'samuel.mc85@gmail.com',
      intent: 'login',
    }),
  });
  assert.equal(loginReq.status, 200);
  const loginReqBody = (await loginReq.json()) as any;
  assert.equal(loginReqBody.alreadyRegistered, true);
  assert.equal(sent.length, emailsBeforeRepeat + 1);
  assert.ok(sent[sent.length - 1].subject.startsWith('Código para entrar no Cestavoa:'));

  const loginCode = sent[sent.length - 1].text.match(/\b(\d{6})\b/)![1];
  const loginVerify = await app.request('/v1/auth/verify-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'samuel.mc85@gmail.com', code: loginCode }),
  });
  assert.equal(loginVerify.status, 200);
  const loginVerifyBody = (await loginVerify.json()) as any;
  assert.equal(loginVerifyBody.trialJustActivated, false);
  assert.equal(loginVerifyBody.alreadyUsed, true);
  assert.equal(loginVerifyBody.status.trialEndsAt, originalTrialEndsAt);
  // Não reenvia e-mail de boas-vindas D0
  assert.equal(sent.length, emailsBeforeRepeat + 1);
});

test('Mercado Pago: checkout processa cartão aprovado, traduz recusa, valida webhook Pix com HMAC e soma receita no /admin', async () => {
  const { sender, sent } = createMockEmailSender();
  const repo = new InMemoryRepository();
  const createdCalls: MpPaymentInput[] = [];
  const mpRecords = new Map<string, MpPaymentResult>();
  const webhookSecret = 'mp-webhook-secret-test';

  const mockMp: MercadoPagoGateway = {
    isConfigured: () => true,
    hasAccessToken: () => true,
    getPublicKey: () => 'APP_USR-public-key-test',
    async createPayment(input) {
      createdCalls.push(input);
      if (input.paymentMethodId === 'visa' && input.token === 'tok_recusado') {
        const res: MpPaymentResult = {
          mpPaymentId: '9001',
          status: 'rejected',
          statusDetail: 'cc_rejected_insufficient_amount',
          paymentMethodId: 'visa',
          externalReference: input.externalReference,
          amountCents: input.amountCents,
          qrCode: null,
          qrCodeBase64: null,
          ticketUrl: null,
        };
        mpRecords.set('9001', res);
        return res;
      }
      if (input.paymentMethodId === 'master') {
        const res: MpPaymentResult = {
          mpPaymentId: '9002',
          status: 'approved',
          statusDetail: 'accredited',
          paymentMethodId: 'master',
          externalReference: input.externalReference,
          amountCents: input.amountCents,
          qrCode: null,
          qrCodeBase64: null,
          ticketUrl: null,
        };
        mpRecords.set('9002', res);
        return res;
      }
      const res: MpPaymentResult = {
        mpPaymentId: '9003',
        status: 'pending',
        statusDetail: 'pending_waiting_transfer',
        paymentMethodId: 'pix',
        externalReference: input.externalReference,
        amountCents: input.amountCents,
        qrCode: '00020101021226820014BR.GOV.BCB.PIX-CESTAVOA',
        qrCodeBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB',
        ticketUrl: 'https://www.mercadopago.com.br/payments/9003/ticket',
      };
      mpRecords.set('9003', res);
      return res;
    },
    async getPayment(mpPaymentId) {
      const found = mpRecords.get(mpPaymentId);
      if (!found) throw new Error('not found');
      return found;
    },
  };

  const app = createApp({
    repo,
    cache: new InMemoryCache(),
    adapterFactory: createMockAdapterFactory(),
    emailSender: sender,
    mpGateway: mockMp,
    mpWebhookSecret: webhookSecret,
    adminEmail: 'cestavoa@gmail.com',
    adminPassword: 'AdminPass123',
    publicBaseUrl: 'https://api.cestavoa.com.br',
    webBaseUrl: 'https://cestavoa.com.br',
    delayMs: 0,
  });

  // 1. Config pública retorna Public Key e planos oficiais
  const cfgRes = await app.request('/v1/payments/config');
  assert.equal(cfgRes.status, 200);
  const cfg = (await cfgRes.json()) as any;
  assert.equal(cfg.configured, true);
  assert.equal(cfg.publicKey, 'APP_USR-public-key-test');
  assert.equal(cfg.plans.length, 3);

  // 2. Cartão recusado retorna 400 traduzido e NÃO libera acesso
  const rejRes = await app.request('/v1/payments/process', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      planChoice: 'pro_monthly',
      email: 'comprador@bh.com.br',
      formData: {
        payment_method_id: 'visa',
        token: 'tok_recusado',
        installments: 1,
        transaction_amount: 0.01,
      },
    }),
  });
  assert.equal(rejRes.status, 400);
  const rejBody = (await rejRes.json()) as any;
  assert.equal(rejBody.status, 'rejected');
  assert.ok(rejBody.error.includes('Saldo ou limite insuficiente'));
  // Valor enviado ao Mercado Pago foi o oficial do servidor (990), não 0.01
  assert.equal(createdCalls[0].amountCents, 990);

  // 3. Cartão aprovado libera Pro Mensal na hora + envia e-mail de confirmação
  const okCardRes = await app.request('/v1/payments/process', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      planChoice: 'pro_monthly',
      email: 'comprador@bh.com.br',
      formData: {
        payment_method_id: 'master',
        token: 'tok_aprovado',
        installments: 1,
        transaction_amount: 1,
      },
    }),
  });
  assert.equal(okCardRes.status, 200);
  const okCardBody = (await okCardRes.json()) as any;
  assert.equal(okCardBody.status, 'approved');
  assert.equal(okCardBody.accountStatus.plan, 'pro');
  assert.equal(okCardBody.accountStatus.hasFullAccess, true);
  assert.equal(createdCalls[1].amountCents, 990);
  assert.equal(sent.length, 1);
  assert.ok(sent[0].subject.includes('Pagamento confirmado'));

  // 4. Pix pendente gera QR Code, rejeita webhook sem HMAC válido e libera após webhook válido
  const pixRes = await app.request('/v1/payments/process', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      planChoice: 'pix_single',
      email: 'pix.cliente@bh.com.br',
      formData: {
        payment_method_id: 'pix',
      },
    }),
  });
  assert.equal(pixRes.status, 200);
  const pixBody = (await pixRes.json()) as any;
  assert.equal(pixBody.status, 'pending');
  assert.ok(pixBody.qrCode.includes('BR.GOV.BCB.PIX'));
  assert.ok(pixBody.qrCodeBase64);

  // Assinatura errada no webhook -> 401
  const badHook = await app.request('/v1/webhooks/mercadopago?data.id=9003&type=payment', {
    method: 'POST',
    headers: {
      'x-signature': 'ts=1704908010,v1=deadbeef',
      'x-request-id': 'req-1',
    },
    body: JSON.stringify({ type: 'payment', data: { id: '9003' } }),
  });
  assert.equal(badHook.status, 401);

  // Marca Pix como aprovado no Mercado Pago e dispara webhook com HMAC válido
  mpRecords.set('9003', { ...mpRecords.get('9003')!, status: 'approved', statusDetail: 'accredited' });
  const ts = '1704908010';
  const reqId = 'req-valid-9003';
  const manifest = `id:9003;request-id:${reqId};ts:${ts};`;
  const v1 = createHmac('sha256', webhookSecret).update(manifest).digest('hex');

  const goodHook = await app.request('/v1/webhooks/mercadopago?data.id=9003&type=payment', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-signature': `ts=${ts},v1=${v1}`,
      'x-request-id': reqId,
    },
    body: JSON.stringify({ type: 'payment', data: { id: '9003' } }),
  });
  assert.equal(goodHook.status, 200);

  // Polling /status confirma pagamento aprovado e pixPassUntil ativo
  const pollRes = await app.request(`/v1/payments/${pixBody.paymentId}/status`);
  assert.equal(pollRes.status, 200);
  const pollBody = (await pollRes.json()) as any;
  assert.equal(pollBody.payment.status, 'approved');
  assert.equal(pollBody.accountStatus.hasFullAccess, true);
  assert.ok(pollBody.accountStatus.activePixPassUntil);

  // 5. Painel /admin soma receita real aprovada (990 + 290 = 1280)
  const adminLogin = await app.request('/v1/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'cestavoa@gmail.com', password: 'AdminPass123' }),
  });
  const adminToken = ((await adminLogin.json()) as any).token;
  const dashRes = await app.request('/v1/admin/dashboard', {
    headers: { 'x-admin-token': adminToken },
  });
  assert.equal(dashRes.status, 200);
  const dash = ((await dashRes.json()) as any).metrics;
  assert.equal(dash.payments.approvedCount, 2);
  assert.equal(dash.payments.totalRevenueCents, 1280);
});

test('GET /v1/catalog/showcase salva catálogo deduplicado por categoria, normaliza 1kg, bloqueia foto errada e cacheia', async () => {
  let searchCalls = 0;
  const repo = new InMemoryRepository();
  const app = createApp({
    repo,
    cache: new InMemoryCache(),
    adapterFactory: (store) => ({
      async getRegionId() {
        return `reg-${store.id}`;
      },
      async search(query) {
        searchCalls += 1;
        const q = query.toLowerCase();
        if (q.includes('ovos')) {
          // Simula loja devolvendo biscoito errado -> match estrito deve rejeitar!
          return [
            {
              skuId: `${store.id}-biscoito`,
              productId: 'p-bisc',
              sellerId: '1',
              name: 'Biscoito Cream Cracker c/ 12',
              brand: 'Marilan',
              unitPriceCents: 499,
              effectivePriceCents: 499,
              measurementUnit: 'un',
              unitMultiplier: 1,
              imageUrl: 'https://loja.vteximg.com.br/biscoito-errado.jpg',
              available: true,
            },
          ];
        }
        if (q.includes('banana')) {
          // Simula Banana pesável 150g (R$ 0,90 unidade / R$ 5,99 kg) -> vitrine 1kg deve exibir R$ 5,99
          return [
            {
              skuId: `${store.id}-banana`,
              productId: 'p-ban',
              sellerId: '1',
              name: 'Banana Prata Kg',
              brand: 'Horti',
              unitPriceCents: store.id === 'atacadao' ? 599 : 699,
              effectivePriceCents: 90,
              measurementUnit: 'kg',
              unitMultiplier: 0.15,
              imageUrl: 'https://atacadaobr.vteximg.com.br/arquivos/ids/999/banana.jpg',
              available: true,
            },
          ];
        }
        return [
          {
            skuId: `${store.id}-${query.slice(0, 6)}`,
            productId: 'p1',
            sellerId: '1',
            name: `${query} Oficial 1L`,
            brand: store.id === 'atacadao' ? 'Itambé' : 'Porto Alegre',
            unitPriceCents: store.id === 'atacadao' ? 459 : 549,
            effectivePriceCents: store.id === 'atacadao' ? 459 : 549,
            measurementUnit: 'un',
            unitMultiplier: 1,
            imageUrl: 'https://atacadaobr.vteximg.com.br/arquivos/ids/12345/leite.jpg',
            available: true,
          },
        ];
      },
      cartLink() {
        return 'https://example.com';
      },
    }),
  });

  const res1 = await app.request('/v1/catalog/showcase?cep=30130010&category=Hortifr%C3%BAti');
  assert.equal(res1.status, 200);
  const body1 = (await res1.json()) as any;
  assert.ok(body1.items.length >= 140);
  const banana = body1.items.find((i: any) => i.id === 'banana-prata');
  assert.ok(banana);
  assert.equal(banana.imageUrl, 'https://atacadaobr.vteximg.com.br/arquivos/ids/999/banana.jpg');
  assert.equal(banana.minPriceCents, 599);
  assert.equal(banana.maxPriceCents, 699);

  // Salvo no banco para reutilizar
  const saved = await repo.listCatalogProducts('Hortifrúti');
  assert.ok(saved.length >= 20);

  const callsAfterFirst = searchCalls;
  assert.ok(callsAfterFirst > 0);

  // Segunda chamada para o mesmo prefixo de CEP e categoria usa cache
  const res2 = await app.request('/v1/catalog/showcase?cep=30130999&category=Hortifr%C3%BAti');
  assert.equal(res2.status, 200);
  assert.equal(searchCalls, callsAfterFirst);

  // Laticínios não aceita biscoito errado como foto/preço de ovos
  const res3 = await app.request(
    '/v1/catalog/showcase?cep=30130010&category=Latic%C3%ADnios%20%26%20Frios'
  );
  assert.equal(res3.status, 200);
  const body3 = (await res3.json()) as any;
  const ovos = body3.items.find((i: any) => i.id === 'ovos-brancos');
  assert.equal(ovos.imageUrl, null);
  assert.equal(ovos.minPriceCents, null);
});

test('POST /v1/match/remove-item e quantity=0 excluem item do carrinho e recalculam totais sem gastar cota', async () => {
  const baseFactory = createMockAdapterFactory();
  const app = createApp({
    repo: new InMemoryRepository(),
    cache: new InMemoryCache(),
    adapterFactory: (store) => {
      const base = baseFactory(store);
      return {
        ...base,
        async search(query) {
          if (query.toLowerCase().includes('cafe')) {
            return [
              {
                skuId: `${store.id}-cafe-pilao`,
                productId: 'p-cafe',
                sellerId: '1',
                name: 'Café Pilão Tradicional 500g',
                brand: 'Pilão',
                unitPriceCents: 1890,
                effectivePriceCents: 1890,
                measurementUnit: 'un',
                unitMultiplier: 1,
                imageUrl: '',
                available: true,
              },
            ];
          }
          return base.search(query);
        },
      };
    },
    delayMs: 0,
  });

  const clientHeaders = {
    'Content-Type': 'application/json',
    'x-cestavoa-client': 'remove-item-user',
  };

  const matchRes = await app.request('/v1/match', {
    method: 'POST',
    headers: clientHeaders,
    body: JSON.stringify({
      cep: '30130-010',
      rawText: '2 caixas de leite integral\n1 cafe 500g',
    }),
  });
  assert.equal(matchRes.status, 200);
  const initial = (await matchRes.json()) as any;
  assert.equal(initial.items.length, 2);

  // Remove o 1º item via POST /v1/match/remove-item
  const leiteId = initial.items[0].id;
  const remRes = await app.request('/v1/match/remove-item', {
    method: 'POST',
    headers: clientHeaders,
    body: JSON.stringify({
      comparisonId: initial.comparisonId,
      itemId: leiteId,
    }),
  });
  assert.equal(remRes.status, 200);
  const afterRemove = (await remRes.json()) as any;
  assert.equal(afterRemove.items.length, 1);
  const atAfter = afterRemove.stores.find((s: any) => s.storeId === 'atacadao');
  assert.equal(atAfter.matchedCount, 1);
  assert.equal(atAfter.totalItems, 1);
  assert.ok(!atAfter.rawCartUrl.includes('leite'));

  // Zerar o item restante via update-quantity (quantity: 0) exclui também
  const cafeId = afterRemove.items[0].id;
  const zeroRes = await app.request('/v1/match/update-quantity', {
    method: 'POST',
    headers: clientHeaders,
    body: JSON.stringify({
      comparisonId: initial.comparisonId,
      itemId: cafeId,
      quantity: 0,
    }),
  });
  assert.equal(zeroRes.status, 200);
  const afterZero = (await zeroRes.json()) as any;
  assert.equal(afterZero.items.length, 0);
  const atEmpty = afterZero.stores.find((s: any) => s.storeId === 'atacadao');
  assert.equal(atEmpty.totalCents, 0);
  assert.equal(atEmpty.matchedCount, 0);
  assert.equal(atEmpty.rawCartUrl, '');

  // Cota mensal continuou 1
  const statusBody = (await (
    await app.request('/v1/account/status', { headers: clientHeaders })
  ).json()) as any;
  assert.equal(statusBody.status.comparisonsUsedThisMonth, 1);
});

test('POST /v1/analytics/visit registra UTMs e agrega trafficSources em GET /v1/admin/dashboard', async () => {
  const app = createApp({
    repo: new InMemoryRepository(),
    cache: new InMemoryCache(),
    adapterFactory: createMockAdapterFactory(),
    adminEmail: 'cestavoa@gmail.com',
    adminPassword: 'secret-pass-utm',
    delayMs: 0,
  });

  const v1 = await app.request('/v1/analytics/visit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-cestavoa-client': 'utm-u1' },
    body: JSON.stringify({
      path: '/',
      utmSource: 'meta',
      utmMedium: 'paid_social',
      utmCampaign: 'bh_sacolao_3mercados',
      utmContent: 'video_chatgpt',
    }),
  });
  assert.equal(v1.status, 200);

  const v2 = await app.request('/v1/analytics/visit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-cestavoa-client': 'utm-u2' },
    body: JSON.stringify({
      path: '/',
      utmSource: 'meta',
      utmMedium: 'paid_social',
      utmCampaign: 'bh_sacolao_3mercados',
      utmContent: 'video_chatgpt',
    }),
  });
  assert.equal(v2.status, 200);

  const v3 = await app.request('/v1/analytics/visit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-cestavoa-client': 'utm-u3' },
    body: JSON.stringify({
      path: '/',
      referrer: 'https://l.instagram.com/',
    }),
  });
  assert.equal(v3.status, 200);

  const loginRes = await app.request('/v1/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'cestavoa@gmail.com', password: 'secret-pass-utm' }),
  });
  assert.equal(loginRes.status, 200);
  const { token } = (await loginRes.json()) as { token: string };

  const dashRes = await app.request('/v1/admin/dashboard', {
    headers: { 'x-admin-token': token },
  });
  assert.equal(dashRes.status, 200);
  const metrics = ((await dashRes.json()) as any).metrics;
  assert.equal(metrics.visits.total, 3);

  const metaSrc = metrics.trafficSources.bySource.find(
    (s: any) => s.source === 'meta' && s.medium === 'paid_social'
  );
  assert.ok(metaSrc);
  assert.equal(metaSrc.visits, 2);

  const igSrc = metrics.trafficSources.bySource.find(
    (s: any) => s.source === 'instagram' && s.medium === 'organico'
  );
  assert.ok(igSrc);
  assert.equal(igSrc.visits, 1);

  assert.equal(metrics.trafficSources.byCampaign.length, 1);
  assert.equal(metrics.trafficSources.byCampaign[0].campaign, 'bh_sacolao_3mercados');
  assert.equal(metrics.trafficSources.byCampaign[0].content, 'video_chatgpt');
  assert.equal(metrics.trafficSources.byCampaign[0].visits, 2);
});
