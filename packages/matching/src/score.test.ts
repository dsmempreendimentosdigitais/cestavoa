import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProductCandidate } from '@cestavoa/shared';
import { computeCartQuantity, pickBest } from './index.js';

function candidate(overrides: Partial<ProductCandidate>): ProductCandidate {
  return {
    skuId: '1',
    productId: 'p1',
    sellerId: '1',
    name: 'Produto',
    brand: 'Marca',
    unitPriceCents: 500,
    effectivePriceCents: 500,
    measurementUnit: 'un',
    unitMultiplier: 1,
    imageUrl: '',
    available: true,
    ...overrides,
  };
}

test('para "leite integral", evita Leite Condensado e Leite em Pó e escolhe Leite UHT', () => {
  const candidates = [
    candidate({
      skuId: '135208',
      name: 'Italac Leite Condensado Integral 395g',
      brand: 'Italac',
      unitPriceCents: 679,
      effectivePriceCents: 679,
    }),
    candidate({
      skuId: '132621',
      name: 'LEITE PO INTEGRAL PIRACANJUBA 380G',
      brand: 'Piracanjuba',
      unitPriceCents: 2299,
      effectivePriceCents: 2299,
    }),
    candidate({
      skuId: '15275',
      name: 'Leite Longa Vida Ita Integral 1L',
      brand: 'Ita',
      unitPriceCents: 489,
      effectivePriceCents: 489,
    }),
    candidate({
      skuId: '15296',
      name: 'Leite UHT Integral Itambé Caixa com Tampa 1l',
      brand: 'Itambé',
      unitPriceCents: 599,
      effectivePriceCents: 599,
    }),
  ];

  const decision = pickBest('leite integral', candidates);
  assert.equal(decision.selected?.skuId, '15275');
  assert.ok(decision.confidence >= 45);
  assert.ok(decision.alternatives.some((a) => a.brand === 'Itambé'));
});

test('respeita preferência de marca e penaliza fardo/atacado', () => {
  const candidates = [
    candidate({
      skuId: 'fardo-1',
      name: 'Fardo Leite Integral Piracanjuba c/ 12 unidades',
      brand: 'Piracanjuba',
      unitPriceCents: 6000,
      effectivePriceCents: 6000,
    }),
    candidate({
      skuId: 'unit-1',
      name: 'Leite Integral Italac 1L',
      brand: 'Italac',
      unitPriceCents: 459,
      effectivePriceCents: 459,
    }),
    candidate({
      skuId: 'unit-2',
      name: 'Leite Integral Piracanjuba 1L',
      brand: 'Piracanjuba',
      unitPriceCents: 519,
      effectivePriceCents: 519,
    }),
  ];

  const decision = pickBest('leite integral', candidates, 'piracanjuba');
  assert.equal(decision.selected?.skuId, 'unit-2');
});

test('para "ovos 12", escolhe cartela de ovos em vez de macarrão com ovos Dona Benta', () => {
  const candidates = [
    candidate({
      skuId: 'dona-benta',
      name: 'Macarrão com Ovos Espaguete Dona Benta 500g',
      brand: 'Dona Benta',
      unitPriceCents: 299,
      effectivePriceCents: 299,
    }),
    candidate({
      skuId: 'ovos-12',
      name: 'Ovos Brancos Grandes Bandeja c/ 12 Unidades',
      brand: 'Mantiqueira',
      unitPriceCents: 1199,
      effectivePriceCents: 1199,
    }),
  ];

  const decision = pickBest('ovos 12', candidates);
  assert.equal(decision.selected?.skuId, 'ovos-12');
  assert.equal(decision.alternatives.length, 0);
});

test('hortifrúti in natura rejeita sucos (Natural One, Kapo) e chicletes (Trident) e não vaza lixo para alternatives', () => {
  const onlyJuice = pickBest('laranja', [
    candidate({
      skuId: 'nat-one',
      name: 'Suco de Laranja Integral Natural One 300ml',
      brand: 'Natural One',
      unitPriceCents: 348,
      effectivePriceCents: 348,
    }),
  ]);
  assert.equal(onlyJuice.selected, null);
  assert.equal(onlyJuice.alternatives.length, 0);

  const morangoDecision = pickBest('morango', [
    candidate({
      skuId: 'kapo-1',
      name: 'Bebida Kapo Morango 200ml',
      brand: 'Kapo',
      unitPriceCents: 248,
      effectivePriceCents: 248,
    }),
    candidate({
      skuId: 'morango-fresco',
      name: 'Morango Bandeja 250g',
      brand: 'Hortifruti',
      unitPriceCents: 999,
      effectivePriceCents: 999,
    }),
  ]);
  assert.equal(morangoDecision.selected?.skuId, 'morango-fresco');
  assert.equal(morangoDecision.alternatives.length, 0);

  const melanciaDecision = pickBest('melancia', [
    candidate({
      skuId: 'trident-1',
      name: 'Chiclete Trident Melancia 8g',
      brand: 'Trident',
      unitPriceCents: 179,
      effectivePriceCents: 179,
    }),
  ]);
  assert.equal(melanciaDecision.selected, null);
});

test('para "carne moida patinho 500g", rejeita carne suína Pamplona e seleciona patinho bovino', () => {
  const decision = pickBest('carne moida patinho 500g', [
    candidate({
      skuId: 'pamplona-suina',
      name: 'Carne Moída Suína Pamplona 500g',
      brand: 'Pamplona',
      unitPriceCents: 949,
      effectivePriceCents: 949,
    }),
    candidate({
      skuId: 'friboi-patinho',
      name: 'Carne Moída Bovina Patinho Resfriada 500g',
      brand: 'Friboi',
      unitPriceCents: 2190,
      effectivePriceCents: 2190,
    }),
  ]);

  assert.equal(decision.selected?.skuId, 'friboi-patinho');
  assert.equal(decision.alternatives.length, 0);
});

test('computeCartQuantity ajusta "24 ovos" para pente c/30 (1) ou c/12 (2) e queijo 300g em frações de 100g (3)', () => {
  const eggsItem = {
    id: 'e1',
    rawText: '24 ovos',
    quantity: 2,
    unit: 'dz',
    searchQuery: 'ovos 12',
    requestedCount: 24,
  };
  assert.equal(
    computeCartQuantity(eggsItem, candidate({ skuId: 'o30', packQuantity: 30 })),
    1
  );
  assert.equal(
    computeCartQuantity(eggsItem, candidate({ skuId: 'o12', packQuantity: 12 })),
    2
  );

  const cheeseItem = {
    id: 'q1',
    rawText: '300g queijo minas frescal',
    quantity: 1,
    unit: 'g',
    searchQuery: 'queijo minas frescal 300g',
    requestedSize: { value: 300, unit: 'g' as const, label: '300g' },
  };
  assert.equal(
    computeCartQuantity(
      cheeseItem,
      candidate({ skuId: 'q100', packSizeGramsOrMl: { value: 100, unit: 'g' } })
    ),
    3
  );
});

test('quando selected é null mas há itens não bloqueados, retorna até 3 suggestions', () => {
  const decision = pickBest('castanha do para organica especial', [
    candidate({
      skuId: 'c1',
      name: 'Castanha do Brasil Pacote 100g',
      brand: 'Nuts',
    }),
  ]);
  assert.equal(decision.selected, null);
  assert.equal(decision.suggestions.length, 1);
  assert.equal(decision.suggestions[0].skuId, 'c1');
});

test('inclui até 14 alternativas e permite marcas tradicionais como 3 Corações além das 6 mais baratas', () => {
  const coffeeBrands = [
    { skuId: 'c-uniao', brand: 'Uniao', name: 'Café Torrado e Moído União 500g', price: 1749 },
    { skuId: 'c-nova', brand: 'Nova Suissa', name: 'Café Torrado e Moído Nova Suissa 500g', price: 1799 },
    { skuId: 'c-barao', brand: 'Barao', name: 'Café Torrado e Moído Barão 500g', price: 1899 },
    { skuId: 'c-caboclo', brand: 'Caboclo', name: 'Café Torrado e Moído Caboclo 500g', price: 2299 },
    { skuId: 'c-fino', brand: 'Fino Grao', name: 'Café Torrado e Moído Fino Grão 500g', price: 2399 },
    { skuId: 'c-dom', brand: 'Dom Pedro', name: 'Café Torrado e Moído Dom Pedro 500g', price: 2399 },
    { skuId: 'c-pilao', brand: 'Pilao', name: 'Café Torrado e Moído Pilão 500g', price: 2590 },
    { skuId: 'c-melitta', brand: 'Melitta', name: 'Café Torrado e Moído Melitta 500g', price: 2650 },
    { skuId: 'c-3c-trad', brand: '3 Coracoes', name: 'Café Torrado e Moído Tradicional 3 Corações 500g', price: 2790 },
    { skuId: 'c-3c-extra', brand: '3 Coracoes', name: 'Café Torrado e Moído Extraforte 3 Corações 500g', price: 2850 },
    { skuId: 'c-3c-terceiro', brand: '3 Coracoes', name: 'Café Torrado e Moído Forte 3 Corações 500g', price: 2990 },
    { skuId: 'c-pelé', brand: 'Pele', name: 'Café Torrado e Moído Pelé 500g', price: 2490 },
  ];

  const decision = pickBest(
    'cafe 500g',
    coffeeBrands.map((b) =>
      candidate({
        skuId: b.skuId,
        brand: b.brand,
        name: b.name,
        unitPriceCents: b.price,
        effectivePriceCents: b.price,
      })
    )
  );

  assert.equal(decision.selected?.skuId, 'c-uniao');
  assert.ok(decision.alternatives.length >= 9);
  assert.ok(decision.alternatives.some((a) => a.skuId === 'c-3c-trad'));
  assert.ok(decision.alternatives.some((a) => a.skuId === 'c-3c-extra'));
  assert.ok(!decision.alternatives.some((a) => a.skuId === 'c-3c-terceiro'));
});

test('regressão consistência: rejeita Macarrão em maçã, Ninho Cremosinho em morango, Nissin em tomate e saco 25kg em batata 1kg', () => {
  const macaOnlyPasta = pickBest(
    'maca 1kg',
    [
      candidate({
        skuId: 'vilma-macarrao',
        name: 'Macarrão Vilma Semolão Espaguete 1kg',
        brand: 'Vilma',
        unitPriceCents: 799,
        effectivePriceCents: 799,
      }),
    ],
    undefined,
    { value: 1000, unit: 'g', label: '1kg' }
  );
  assert.equal(macaOnlyPasta.selected, null);
  assert.equal(macaOnlyPasta.suggestions.length, 0);

  const macaWithFruit = pickBest(
    'maçã 1kg',
    [
      candidate({
        skuId: 'vilma-macarrao',
        name: 'Macarrão Vilma Semolão Espaguete 1kg',
        brand: 'Vilma',
        unitPriceCents: 799,
        effectivePriceCents: 799,
      }),
      candidate({
        skuId: 'maca-gala',
        name: 'Maçã Gala 1kg',
        brand: 'Hortifruti',
        unitPriceCents: 999,
        effectivePriceCents: 999,
      }),
    ],
    undefined,
    { value: 1000, unit: 'g', label: '1kg' }
  );
  assert.equal(macaWithFruit.selected?.skuId, 'maca-gala');
  assert.equal(macaWithFruit.alternatives.length, 0);

  const morangoDecision = pickBest('bandeja morango', [
    candidate({
      skuId: 'ninho-cremosinho',
      name: 'NINHO Cremosinho Sabor Shake de Morango e Banana 180ml',
      brand: 'Ninho',
      unitPriceCents: 199,
      effectivePriceCents: 199,
      packSizeGramsOrMl: { value: 180, unit: 'ml' },
    }),
    candidate({
      skuId: 'morango-250',
      name: 'Morango Bandeja 250g',
      brand: 'Hortifruti',
      unitPriceCents: 799,
      effectivePriceCents: 799,
    }),
  ]);
  assert.equal(morangoDecision.selected?.skuId, 'morango-250');
  assert.equal(morangoDecision.alternatives.length, 0);

  const morangoOnlyNinho = pickBest('morango', [
    candidate({
      skuId: 'ninho-cremosinho',
      name: 'NINHO Cremosinho Sabor Shake de Morango e Banana 180ml',
      brand: 'Ninho',
      unitPriceCents: 199,
      effectivePriceCents: 199,
      packSizeGramsOrMl: { value: 180, unit: 'ml' },
    }),
  ]);
  assert.equal(morangoOnlyNinho.selected, null);
  assert.equal(morangoOnlyNinho.suggestions.length, 0);

  const tomateDecision = pickBest(
    'tomate 1kg',
    [
      candidate({
        skuId: 'nissin-tomate',
        name: 'Macarrão Instantaneo Nissin Lámen Turma da Mônica Tomate 75g',
        brand: 'Nissin',
        unitPriceCents: 299,
        effectivePriceCents: 299,
      }),
      candidate({
        skuId: 'tomate-italiano',
        name: 'Tomate Italiano 1kg',
        brand: 'Hortifruti',
        unitPriceCents: 899,
        effectivePriceCents: 899,
      }),
    ],
    undefined,
    { value: 1000, unit: 'g', label: '1kg' }
  );
  assert.equal(tomateDecision.selected?.skuId, 'tomate-italiano');
  assert.equal(tomateDecision.alternatives.length, 0);

  const tomateOnlyNissin = pickBest('tomate 1kg', [
    candidate({
      skuId: 'nissin-tomate',
      name: 'Macarrão Instantaneo Nissin Lámen Turma da Mônica Tomate 75g',
      brand: 'Nissin',
      unitPriceCents: 299,
      effectivePriceCents: 299,
    }),
  ]);
  assert.equal(tomateOnlyNissin.selected, null);
  assert.equal(tomateOnlyNissin.suggestions.length, 0);

  const batataDecision = pickBest(
    'batata inglesa 1kg',
    [
      candidate({
        skuId: 'batata-saco-25',
        name: 'Batata Lavada Saco 25kg',
        brand: 'Atacadão',
        unitPriceCents: 18900,
        effectivePriceCents: 18900,
        packSizeGramsOrMl: { value: 25000, unit: 'g' },
      }),
      candidate({
        skuId: 'batata-1kg',
        name: 'Batata Inglesa 1kg',
        brand: 'Hortifruti',
        unitPriceCents: 899,
        effectivePriceCents: 899,
        packSizeGramsOrMl: { value: 1000, unit: 'g' },
      }),
    ],
    undefined,
    { value: 1000, unit: 'g', label: '1kg' }
  );
  assert.equal(batataDecision.selected?.skuId, 'batata-1kg');

  const milkBlocked = pickBest('leite integral', [
    candidate({ skuId: 'm1', name: 'Leite Condensado Integral 395g', brand: 'Italac' }),
    candidate({ skuId: 'm2', name: 'Creme de Leite UHT 200g', brand: 'Piracanjuba' }),
    candidate({ skuId: 'm3', name: 'NINHO Cremosinho Shake 180ml', brand: 'Ninho' }),
  ]);
  assert.equal(milkBlocked.selected, null);
  assert.equal(milkBlocked.suggestions.length, 0);

  const batataPalhaDecision = pickBest('batata palha', [
    candidate({
      skuId: 'batata-palha',
      name: 'Batata Palha Tradicional Yoki 105g',
      brand: 'Yoki',
      unitPriceCents: 799,
      effectivePriceCents: 799,
    }),
  ]);
  assert.equal(batataPalhaDecision.selected?.skuId, 'batata-palha');
});
