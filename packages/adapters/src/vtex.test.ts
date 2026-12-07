import test from 'node:test';
import assert from 'node:assert/strict';
import { enrichCandidateMetrics, VtexAdapter } from './vtex.js';

test('faz fallback automático de intelligent-search (404) para catalog_system (206) e calcula unitMultiplier em kg', async () => {
  const calls: string[] = [];
  const fakeFetch: typeof fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    if (url.includes('intelligent-search')) {
      return new Response('Not Found', { status: 404 });
    }
    return new Response(
      JSON.stringify([
        {
          productId: '256',
          brand: 'Hortifruti',
          items: [
            {
              itemId: '25659',
              nameComplete: 'Banana Prata 800g',
              measurementUnit: 'kg',
              unitMultiplier: 0.8,
              images: [{ imageUrl: 'https://img.example/banana.jpg' }],
              sellers: [
                {
                  sellerId: '1',
                  sellerDefault: true,
                  commertialOffer: { Price: 4.99, AvailableQuantity: 50 },
                },
              ],
            },
          ],
        },
      ]),
      { status: 206, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const adapter = new VtexAdapter({
    baseUrl: 'https://www.apoioentrega.com',
    searchMode: 'intelligent-search',
    fetchFn: fakeFetch,
  });

  const results = await adapter.search('banana prata');
  assert.equal(calls.length, 2);
  assert.ok(calls[0].includes('intelligent-search'));
  assert.ok(
    calls[1].includes('catalog_system') &&
      calls[1].includes('OrderByScoreDESC') &&
      calls[1].includes('ft=banana%20prata') &&
      !calls[1].includes('ft=banana+prata')
  );
  assert.equal(results.length, 1);
  assert.equal(results[0].unitPriceCents, 499);
  assert.equal(results[0].effectivePriceCents, 399);
  assert.equal(results[0].unitMultiplier, 0.8);
});

test('usa checkoutBaseUrl (secure.atacadao.com.br) ao montar cartLink do Atacadão', () => {
  const adapter = new VtexAdapter({
    baseUrl: 'https://www.atacadao.com.br',
    checkoutBaseUrl: 'https://secure.atacadao.com.br',
    salesChannel: '1',
  });

  const link = adapter.cartLink([
    { skuId: '32346', qty: 5, sellerId: '1' },
    { skuId: '32839', qty: 1, sellerId: 'atacadaobr684' },
  ]);

  assert.equal(
    link,
    'https://secure.atacadao.com.br/checkout/cart/add?sku=32346&qty=5&seller=1&sku=32839&qty=1&seller=atacadaobr684&sc=1'
  );
});

test('simulate valida estoque por CEP e sc=5 e marca itens sem estoque/omitidos como indisponíveis', async () => {
  let calledUrl = '';
  const adapter = new VtexAdapter({
    baseUrl: 'https://www.apoioentrega.com',
    salesChannel: '5',
    searchMode: 'catalog-system',
    fetchFn: async (input) => {
      calledUrl = String(input);
      return new Response(
        JSON.stringify({
          items: [
            { id: '15275', availability: 'available', sellingPrice: 419, seller: '1' },
            { id: '8140', availability: 'withoutStock', sellingPrice: 2299, seller: '1' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });

  const sim = await adapter.simulate(
    [
      { skuId: '15275', qty: 5, sellerId: '1' },
      { skuId: '8140', qty: 1, sellerId: '1' },
      { skuId: '99999', qty: 1, sellerId: '1' }, // omitido pela VTEX (ORD027)
    ],
    '30840-190'
  );

  assert.ok(calledUrl.includes('/api/checkout/pub/orderForms/simulation?sc=5'));
  assert.ok(sim !== null);
  assert.equal(sim.get('15275')?.available, true);
  assert.equal(sim.get('15275')?.sellingPriceCents, 419);
  assert.equal(sim.get('8140')?.available, false);
  assert.equal(sim.get('99999')?.available, false);

  const link = adapter.cartLink([{ skuId: '15275', qty: 5, sellerId: '1' }]);
  assert.ok(link.endsWith('&sc=5'));
});

test('enrichCandidateMetrics calcula promoção OFF, R$/kg em queijo fracionado (100g) e R$/ovo (c/ 30)', () => {
  const cheese = enrichCandidateMetrics({
    skuId: 'q1',
    productId: 'pq1',
    sellerId: '1',
    name: 'Queijo Minas Frescal Peça',
    brand: 'Porto Alegre',
    unitPriceCents: 6240,
    effectivePriceCents: 624,
    listPriceCents: 780,
    measurementUnit: 'kg',
    unitMultiplier: 0.1,
    imageUrl: '',
    available: true,
  });
  assert.equal(cheese.discountPercent, 20);
  assert.deepEqual(cheese.packSizeGramsOrMl, { value: 100, unit: 'g' });
  assert.equal(cheese.normalizedUnitPriceLabel, 'R$ 62,40/kg');

  const eggs = enrichCandidateMetrics({
    skuId: 'o1',
    productId: 'po1',
    sellerId: '1',
    name: 'Ovos Brancos Grandes Cartela c/ 30 Unidades',
    brand: 'Mantiqueira',
    unitPriceCents: 2400,
    effectivePriceCents: 2400,
    measurementUnit: 'un',
    unitMultiplier: 1,
    imageUrl: '',
    available: true,
  });
  assert.equal(eggs.packQuantity, 30);
  assert.equal(eggs.normalizedUnitPriceLabel, 'R$ 0,80/ovo (c/ 30)');
});

test('simulate divide listas acima de 50 SKUs em lotes e mescla os resultados', async () => {
  const chunkSizes: number[] = [];
  const adapter = new VtexAdapter({
    baseUrl: 'https://www.supernosso.com',
    salesChannel: '1',
    fetchFn: async (_input, init) => {
      const parsed = JSON.parse(String(init?.body ?? '{}')) as {
        items?: Array<{ id: string; seller: string }>;
      };
      const reqItems = parsed.items ?? [];
      chunkSizes.push(reqItems.length);
      return new Response(
        JSON.stringify({
          items: reqItems.map((i, idx) => ({
            id: i.id,
            availability: idx % 10 === 0 ? 'withoutStock' : 'available',
            sellingPrice: 1299,
            seller: i.seller,
          })),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });

  const manyItems = Array.from({ length: 65 }, (_, i) => ({
    skuId: `sku-${i + 1}`,
    qty: 1,
    sellerId: '1',
  }));
  const sim = await adapter.simulate(manyItems, '30130-010');
  assert.ok(sim !== null);
  assert.equal(chunkSizes.length, 2);
  assert.deepEqual(chunkSizes.sort((a, b) => b - a), [50, 15]);
  assert.equal(sim.size, 65);
  assert.equal(sim.get('sku-1')?.available, false);
  assert.equal(sim.get('sku-65')?.available, true);
});
