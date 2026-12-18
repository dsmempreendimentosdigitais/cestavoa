import test from 'node:test';
import assert from 'node:assert/strict';
import { getFallbackSearchQueries, parseShoppingList } from './index.js';

test('preserva quantidades iniciais e não apaga números de "5 caixas de leite" ou "500g patinho"', () => {
  const items = parseShoppingList(`
    5 caixas de leite integral
    500g patinho moido
    2 arroz 5kg
    leite integral x6
    - 3 bananas prata
    1. café 500g
  `);

  assert.equal(items.length, 6);

  assert.equal(items[0].quantity, 5);
  assert.equal(items[0].unit, 'caixas');
  assert.equal(items[0].searchQuery, 'leite integral');

  assert.equal(items[1].quantity, 1);
  assert.equal(items[1].unit, 'g');
  assert.equal(items[1].searchQuery, 'patinho moido 500g');
  assert.deepEqual(items[1].requestedSize, { value: 500, unit: 'g', label: '500g' });

  assert.equal(items[2].quantity, 2);
  assert.equal(items[2].searchQuery, 'arroz 5kg');
  assert.deepEqual(items[2].requestedSize, { value: 5000, unit: 'g', label: '5kg' });

  assert.equal(items[3].quantity, 6);
  assert.equal(items[3].searchQuery, 'leite integral');

  assert.equal(items[4].quantity, 3);
  assert.equal(items[4].searchQuery, 'bananas prata');

  assert.equal(items[5].quantity, 1);
  assert.equal(items[5].searchQuery, 'café 500g');
  assert.deepEqual(items[5].requestedSize, { value: 500, unit: 'g', label: '500g' });
});

test('aceita lista em linha única separada por vírgula', () => {
  const items = parseShoppingList('arroz 5kg, 2 feijao carioca 1kg, azeite 500ml');
  assert.equal(items.length, 3);
  assert.equal(items[0].searchQuery, 'arroz 5kg');
  assert.equal(items[1].quantity, 2);
  assert.equal(items[1].searchQuery, 'feijao carioca 1kg');
  assert.equal(items[2].requestedSize?.value, 500);
});

test('converte "24 ovos" em 2 cartelas de 12 e hortifrúti contado ("12 bananas", "10 laranjas") para kg', () => {
  const items = parseShoppingList(`
    24 ovos
    12 bananas
    10 laranjas
    5 tomates
    4 maçãs
  `);

  assert.equal(items[0].quantity, 2);
  assert.equal(items[0].unit, 'dz');
  assert.equal(items[0].searchQuery, 'ovos 12');

  assert.equal(items[1].quantity, 2);
  assert.equal(items[1].unit, 'kg');
  assert.equal(items[1].searchQuery, 'banana');

  assert.equal(items[2].quantity, 2);
  assert.equal(items[2].unit, 'kg');
  assert.equal(items[2].searchQuery, 'laranja');

  assert.equal(items[3].quantity, 1);
  assert.equal(items[3].unit, 'kg');
  assert.equal(items[3].searchQuery, 'tomate');

  assert.equal(items[4].quantity, 1);
  assert.equal(items[4].unit, 'kg');
  assert.equal(items[4].searchQuery, 'maçã');
});

test('suporta "1 litro leite desnatado", "1 pedaço melancia", "1 cabeça alho" e "1 cacho uva"', () => {
  const items = parseShoppingList(`
    1 litro leite desnatado
    1 pedaço melancia
    1 cabeça alho
    1 cacho uva
  `);

  assert.equal(items[0].quantity, 1);
  assert.equal(items[0].unit, 'l');
  assert.equal(items[0].searchQuery, 'leite desnatado 1l');

  assert.equal(items[1].searchQuery, 'melancia');
  assert.equal(items[2].searchQuery, 'alho');
  assert.equal(items[3].searchQuery, 'uva');
});

test('define requestedCount em "24 ovos" e gera sinônimos PT-BR no fallback', () => {
  const [eggs] = parseShoppingList('24 ovos');
  assert.equal(eggs.requestedCount, 24);
  assert.equal(eggs.quantity, 2);

  const fallbacks = getFallbackSearchQueries('carne moída patinho 500g');
  assert.ok(fallbacks.includes('patinho moido'));
  assert.ok(fallbacks.includes('carne patinho'));

  const chickenFallbacks = getFallbackSearchQueries('peito de frango sem osso 500g');
  assert.ok(chickenFallbacks.includes('file de peito de frango'));
});

test('itens digitados sem número (como "feijao", "feijao carioca", "feijao carioca 1kg") ficam com quantidade 1', () => {
  const items = parseShoppingList('feijao\nfeijao carioca\nfeijao carioca 1kg');
  assert.equal(items.length, 3);
  for (const item of items) {
    assert.equal(item.quantity, 1);
  }
});

test('desambigua "1kg maca" para "maçã 1kg" e gera sinônimos para morango e tomate', () => {
  const [macaItem] = parseShoppingList('1kg maca');
  assert.equal(macaItem.searchQuery, 'maçã 1kg');
  assert.deepEqual(macaItem.requestedSize, { value: 1000, unit: 'g', label: '1kg' });

  const macaFallbacks = getFallbackSearchQueries('maca 1kg');
  assert.ok(macaFallbacks.includes('maçã gala'));

  const morangoFallbacks = getFallbackSearchQueries('bandeja morango');
  assert.ok(morangoFallbacks.includes('morango bandeja'));

  const tomateFallbacks = getFallbackSearchQueries('tomate 1kg');
  assert.ok(tomateFallbacks.includes('tomate italiano'));
});
