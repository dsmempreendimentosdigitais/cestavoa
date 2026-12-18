import { randomUUID } from 'node:crypto';
import type { ParsedListItem, RequestedSize } from '@cestavoa/shared';

const PREFIX_UNIT =
  /^(\d+(?:[.,]\d+)?)\s*(kg|g|gr|gramas?|l|ml|litros?|un|unidades?|pct|pacotes?|cx|caixas?|bandejas?|maços?|macos?|latas?|potes?|dúzias?|duzias?|pedaços?|pedacos?|cabeças?|cabecas?|cachos?|fatias?|garrafas?|vidros?|sachês?|saches?|rolos?)\b\s*(?:de\s+)?(.+)$/i;
const SUFFIX_QTY = /^(.+?)\s*[x×]\s*(\d+)$/i;
const SUFFIX_SIZE = /^(.+?)\s+(\d+(?:[.,]\d+)?)\s*(kg|g|gr|gramas?|l|ml|litros?)\b$/i;
const SIMPLE_QTY = /^(\d+)\s+(?:de\s+)?(.+)$/i;
const BULLET_ONLY = /^\s*(?:[-*•]+|\d+[.)])\s+/;
const WEIGHT_OR_VOL_UNITS = new Set(['g', 'gr', 'grama', 'gramas', 'kg', 'ml', 'l', 'litro', 'litros']);

function normalizeWeightUnit(rawUnit: string): string {
  const u = rawUnit.toLowerCase();
  if (u === 'litro' || u === 'litros') return 'l';
  if (u === 'gr' || u === 'grama' || u === 'gramas') return 'g';
  return u;
}

const PRODUCE_RULES: Array<{ re: RegExp; gramsPerUnit: number; singular: string }> = [
  { re: /^bananas?\b/i, gramsPerUnit: 120, singular: 'banana' },
  { re: /^laranjas?\b/i, gramsPerUnit: 180, singular: 'laranja' },
  { re: /^tomates?\b/i, gramsPerUnit: 150, singular: 'tomate' },
  { re: /^(?:maçãs?|macas?)\b/i, gramsPerUnit: 150, singular: 'maçã' },
  { re: /^(?:limões?|limoes?)\b/i, gramsPerUnit: 80, singular: 'limão' },
  { re: /^cenouras?\b/i, gramsPerUnit: 150, singular: 'cenoura' },
  { re: /^cebolas?\b/i, gramsPerUnit: 150, singular: 'cebola' },
  { re: /^batatas?\b/i, gramsPerUnit: 150, singular: 'batata' },
];

function toRequestedSize(qty: number, rawUnit: string): RequestedSize | undefined {
  const u = rawUnit.toLowerCase();
  if (u === 'kg') {
    return { value: Math.round(qty * 1000), unit: 'g', label: `${qty}kg` };
  }
  if (u === 'g' || u === 'gr' || u === 'gramas') {
    return { value: Math.round(qty), unit: 'g', label: `${qty}g` };
  }
  if (u === 'l' || u === 'litros') {
    return { value: Math.round(qty * 1000), unit: 'ml', label: `${qty}l` };
  }
  if (u === 'ml') {
    return { value: Math.round(qty), unit: 'ml', label: `${qty}ml` };
  }
  return undefined;
}

function splitLines(raw: string): string[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  // Suporta lista em linha única separada por vírgula ou ponto e vírgula
  if (lines.length === 1 && /[,;]/.test(lines[0])) {
    return lines[0].split(/[;,]+/).map((s) => s.trim());
  }
  return lines;
}

function fixAmbiguousSearchWord(q: string): string {
  return q
    .replace(/\bmacas\b/gi, 'maçãs')
    .replace(/\bmaca\b(?!\s+peruana)/gi, 'maçã');
}

/** Converte lista de compras em texto livre para itens estruturados sem apagar quantidades. */
export function parseShoppingList(raw: string): ParsedListItem[] {
  return splitLines(raw)
    .map((l) => l.replace(BULLET_ONLY, '').trim())
    .filter((l) => l.length >= 2)
    .map((line) => {
      const u = line.match(PREFIX_UNIT);
      if (u) {
        const q = parseFloat(u[1].replace(',', '.'));
        const rawUnit = u[2].toLowerCase();
        const unit = normalizeWeightUnit(rawUnit);
        const product = u[3].trim();
        const isWeight = WEIGHT_OR_VOL_UNITS.has(rawUnit);
        const requestedSize = isWeight ? toRequestedSize(q, unit) : undefined;
        return {
          id: randomUUID(),
          rawText: line,
          quantity: isWeight ? 1 : Math.max(1, Math.ceil(q)),
          unit,
          searchQuery: fixAmbiguousSearchWord(isWeight ? `${product} ${q}${unit}` : product),
          requestedSize,
        };
      }

      const x = line.match(SUFFIX_QTY);
      if (x) {
        const product = x[1].trim();
        const qty = Math.max(1, parseInt(x[2], 10));
        const innerSize = product.match(SUFFIX_SIZE);
        return {
          id: randomUUID(),
          rawText: line,
          quantity: qty,
          unit: 'un',
          searchQuery: fixAmbiguousSearchWord(product),
          requestedSize: innerSize
            ? toRequestedSize(parseFloat(innerSize[2].replace(',', '.')), innerSize[3])
            : undefined,
        };
      }

      const s = line.match(SIMPLE_QTY);
      if (s) {
        const qty = Math.max(1, parseInt(s[1], 10));
        const product = s[2].trim();

        // Converte quantidade individual de ovos (ex.: "24 ovos") em cartelas de 12 unidades
        if (qty >= 6 && /^ovos?\b/i.test(product)) {
          const cartons = Math.max(1, Math.round(qty / 12));
          const query = /\b12\b/.test(product) ? product : `${product} 12`;
          return {
            id: randomUUID(),
            rawText: line,
            quantity: cartons,
            unit: 'dz',
            searchQuery: query,
            requestedCount: qty,
          };
        }

        // Converte hortifrúti contado em unidades (ex.: "12 bananas", "10 laranjas") para kg estimado
        if (qty >= 4) {
          const produce = PRODUCE_RULES.find((rule) => rule.re.test(product));
          if (produce) {
            const estimatedKg = Math.max(1, Math.ceil((qty * produce.gramsPerUnit) / 1000));
            const singularProduct = product.replace(produce.re, produce.singular);
            return {
              id: randomUUID(),
              rawText: line,
              quantity: estimatedKg,
              unit: 'kg',
              searchQuery: fixAmbiguousSearchWord(singularProduct),
            };
          }
        }

        const innerSize = product.match(SUFFIX_SIZE);
        return {
          id: randomUUID(),
          rawText: line,
          quantity: qty,
          unit: 'un',
          searchQuery: fixAmbiguousSearchWord(product),
          requestedSize: innerSize
            ? toRequestedSize(parseFloat(innerSize[2].replace(',', '.')), innerSize[3])
            : undefined,
        };
      }

      const z = line.match(SUFFIX_SIZE);
      if (z) {
        const q = parseFloat(z[2].replace(',', '.'));
        const unit = z[3].toLowerCase();
        return {
          id: randomUUID(),
          rawText: line,
          quantity: 1,
          unit,
          searchQuery: fixAmbiguousSearchWord(line),
          requestedSize: toRequestedSize(q, unit),
        };
      }

      return {
        id: randomUUID(),
        rawText: line,
        quantity: 1,
        searchQuery: fixAmbiguousSearchWord(line),
      };
    });
}

const SYNONYM_RULES: Array<[string, string[]]> = [
  ['carne moida patinho', ['patinho moido', 'carne patinho']],
  ['peito de frango sem osso', ['file de peito de frango', 'peito de frango']],
  ['queijo minas frescal', ['queijo minas', 'minas frescal']],
  ['creme de ricota light', ['creme ricota light', 'creme de ricota']],
  ['requeijao light', ['requeijao cremoso light', 'requeijao']],
  ['iogurte natural sem acucar', ['iogurte natural', 'iogurte natural desnatado']],
  ['wrap integral rap10', ['rap10 integral', 'rap 10 integral', 'wrap integral']],
  ['pao de forma integral', ['pao integral', 'pao forma integral']],
  ['aveia em flocos', ['aveia flocos', 'aveia']],
  ['goma de tapioca', ['tapioca hidratada', 'tapioca']],
  ['flocao de milho', ['flocao milho', 'cuscuz flocao']],
  ['cacau em po 100%', ['cacau em po', 'cacau 100']],
  ['semente de chia', ['chia']],
  ['castanha do para', ['castanha para', 'castanha do brasil']],
  ['couve manteiga', ['couve']],
  ['alface americana', ['alface']],
  ['maca', ['maçã gala', 'maçã fuji']],
  ['morango', ['morango bandeja', 'morango fresco']],
  ['tomate', ['tomate italiano', 'tomate salada']],
  ['batata inglesa', ['batata lavada', 'batata monalisa']],
  ['cebola', ['cebola nacional', 'cebola branca']],
  ['banana prata', ['banana prata kg', 'banana caturra']],
  ['laranja pera', ['laranja pera kg', 'laranja']],
  ['mamao', ['mamão papaia', 'mamão formosa']],
  ['melao', ['melão amarelo']],
  ['limao', ['limão taiti']],
];

function normQuery(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Gera queries alternativas (sinônimos PT-BR e simplificação) para recuperar itens sem match. */
export function getFallbackSearchQueries(query: string): string[] {
  const originalNorm = normQuery(query);
  const withoutSize = originalNorm
    .replace(/\s+\d+(?:[.,]\d+)?\s*(?:kg|g|gr|gramas?|l|ml|litros?)\b/gi, '')
    .trim();

  const out: string[] = [];
  for (const [key, synonyms] of SYNONYM_RULES) {
    if (originalNorm.includes(key) || withoutSize === key) {
      for (const s of synonyms) out.push(s);
    }
  }

  const simplified = withoutSize
    .replace(/\b(sem osso|sem acucar|em flocos|extra virgem|100%|desnatado)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (withoutSize && withoutSize !== originalNorm) out.push(withoutSize);
  if (simplified && simplified.length >= 3 && simplified !== originalNorm) out.push(simplified);

  const seen = new Set<string>([originalNorm]);
  return out.filter((q) => {
    const n = normQuery(q);
    if (!n || seen.has(n)) return false;
    seen.add(n);
    return true;
  });
}
