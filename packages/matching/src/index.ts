import type { ParsedListItem, ProductCandidate, RequestedSize } from '@cestavoa/shared';

export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const BULK_REGEX =
  /\b(fardo|fdo|caixa com\s+\d+|cx c\/\s?\d+|atacado|display|kit|c\/\s?\d{2,}|pack|\d{1,2}x)\b/i;
const EGG_BULK_REGEX = /\b(fardo|fdo|caixa com\s+\d+|atacado|display)\b/i;

const UNWANTED_MODIFIERS = [
  'condensado',
  'em po',
  'creme',
  'doce',
  'zero lactose',
  'sem lactose',
  'diet',
  'light',
  'organico',
  'achocolatado',
  'infantil',
  'pet',
];

const EGG_DERIVATIVES = [
  'macarrao',
  'massa',
  'espaguete',
  'talharim',
  'parafuso',
  'penne',
  'lasanha',
  'biscoito',
  'bolacha',
  'bolo',
  'mistura',
  'chocolate',
  'pascoa',
  'bombom',
  'maionese',
  'panetone',
  'colomba',
  'codorna',
];

const EGG_DERIVATIVE_ALLOWED_IN_QUERY = [
  'macarrao',
  'massa',
  'lasanha',
  'biscoito',
  'pascoa',
  'chocolate',
  'maionese',
  'pao',
  'codorna',
];

const FRESH_PRODUCE_REGEX =
  /\b(bananas?|laranjas?|morangos?|abacates?|mamao|mamoes|melancias?|melao|meloes|abacaxis?|macas?|uvas?|limao|limoes|couves?|espinafres?|alfaces?|hortelas?|tomates?|cenouras?|cebolas?|alhos?|gengibres?|batatas?|brocolis|mangas?|peras?|kiwis?)\b/;

const PROCESSED_INTENT_IN_QUERY = [
  'suco',
  'nectar',
  'refresco',
  'cha',
  'geleia',
  'gelatina',
  'bala',
  'chiclete',
  'bolo',
  'biscoito',
  'iogurte',
  'sorvete',
  'polpa',
  'vinagre',
  'detergente',
  'sabao',
  'sabonete',
  'desinfetante',
  'limpador',
  'shampoo',
  'dental',
  'enxaguante',
  'molho',
  'extrato',
  'tempero',
  'pasta',
  'frito',
  'triturado',
  'passa',
  'chips',
  'doce',
  'barra',
  'hidratante',
  'aromatizante',
  'odorizador',
];

const NON_PRODUCE_BLOCKLIST = [
  'suco',
  'nectar',
  'refresco',
  'bebida',
  'refrigerante',
  'isotonico',
  'energetico',
  'kapo',
  'tang',
  'clight',
  'del valle',
  'natural one',
  'xarope',
  'polpa',
  'chiclete',
  'goma de mascar',
  'drops',
  'trident',
  'halls',
  'mentos',
  'pirulito',
  'gelatina',
  'geleia',
  'biscoito',
  'bolacha',
  'wafer',
  'cookie',
  'chocolate',
  'sorvete',
  'picole',
  'iogurte',
  'petit',
  'cereal',
  'papinha',
  'detergente',
  'lava loucas',
  'lava-loucas',
  'sabao',
  'sabonete',
  'amaciante',
  'desinfetante',
  'limpador',
  'multiuso',
  'agua sanitaria',
  'esponja',
  'odorizador',
  'aromatizante',
  'difusor',
  'shampoo',
  'condicionador',
  'dental',
  'enxaguante',
  'desodorante',
  'hidratante',
  'locao',
  'fralda',
  'vinagre',
  'azeite',
  'molho',
  'extrato',
  'catchup',
  'ketchup',
  'maionese',
  'mostarda',
  'tempero',
  'caldo',
  'pasta de alho',
  'alho frito',
  'alho triturado',
  'torrada',
  'conserva',
  'desidratad',
  'uva passa',
  'passas',
  'chips',
];

const NON_PRODUCE_WORD_REGEX = /\b(cha|bala|doce|bolo|barra|pet)\b/;

const BEEF_CUTS = [
  'patinho',
  'acem',
  'alcatra',
  'contra file',
  'contrafile',
  'coxao',
  'maminha',
  'fraldinha',
  'picanha',
];

const NON_BEEF_BLOCKLIST = [
  'suino',
  'suina',
  'pernil',
  'lombo',
  'panceta',
  'bacon',
  'linguica',
  'salsicha',
  'mortadela',
  'hamburguer',
  'almondega',
  'kibe',
  'empanado',
  'lasanha',
  'racao',
  'caes',
  'gatos',
];

const NON_CHICKEN_BLOCKLIST = [
  'hamburguer',
  'linguica',
  'salsicha',
  'mortadela',
  'nuggets',
  'empanado',
  'steak',
  'lasanha',
  'pizza',
  'pastel',
  'coxinha',
  'caldo',
  'tempero',
  'macarrao',
  'miojo',
  'racao',
  'caes',
  'gatos',
  'sache',
];

const NON_CHEESE_BLOCKLIST = [
  'pao de queijo',
  'biscoito',
  'salgadinho',
  'pipoca',
  'macarrao',
  'miojo',
  'lasanha',
  'molho',
  'pastel',
];

const NON_FOOD_HYGIENE_PET = [
  'sabonete',
  'shampoo',
  'condicionador',
  'hidratante',
  'desodorante',
  'creme dental',
  'racao',
  'petisco para',
];

export interface MatchDecision {
  selected: ProductCandidate | null;
  confidence: number;
  alternatives: ProductCandidate[];
  suggestions: ProductCandidate[];
}

/** Ajusta a quantidade real de compra conforme embalagem do SKU (ex.: 24 ovos em pente c/ 30 -> 1; 300g em fração de 100g -> 3). */
export function computeCartQuantity(item: ParsedListItem, candidate: ProductCandidate): number {
  if (item.requestedCount && candidate.packQuantity && candidate.packQuantity > 0) {
    return Math.max(1, Math.round(item.requestedCount / candidate.packQuantity));
  }
  if (
    item.requestedSize &&
    candidate.packSizeGramsOrMl &&
    item.requestedSize.unit === candidate.packSizeGramsOrMl.unit &&
    candidate.packSizeGramsOrMl.value > 0 &&
    candidate.packSizeGramsOrMl.value <= item.requestedSize.value * 0.75
  ) {
    return Math.min(
      10,
      Math.max(1, Math.round(item.requestedSize.value / candidate.packSizeGramsOrMl.value))
    );
  }
  return item.quantity;
}

/** Seleciona o melhor SKU candidato penalizando fardos e derivados não solicitados. */
export function pickBest(
  query: string,
  candidates: ProductCandidate[],
  preferredBrand?: string,
  requestedSize?: RequestedSize
): MatchDecision {
  if (candidates.length === 0) {
    return { selected: null, confidence: 0, alternatives: [], suggestions: [] };
  }

  const qn = normalizeText(query);
  const tokens = qn.split(/\s+/).filter((x) => x.length > 2);
  const isEggQuery = /\bovos?\b/.test(qn);
  const isFreshProduceQuery =
    FRESH_PRODUCE_REGEX.test(qn) &&
    !PROCESSED_INTENT_IN_QUERY.some((w) => new RegExp(`\\b${w}\\b`).test(qn));
  const requestedBeefCut = BEEF_CUTS.find((cut) => qn.includes(cut));
  const isBeefQuery = Boolean(requestedBeefCut) && !/\b(suin|porco|frango|ave)\b/.test(qn);
  const isChickenQuery = /\bfrango\b/.test(qn);
  const isCheeseQuery =
    /\bqueijo\b/.test(qn) && !/\b(pao|biscoito|salgadinho|macarrao|molho)\b/.test(qn);
  const isHygieneOrPetQuery =
    /\b(sabonete|shampoo|condicionador|hidratante|desodorante|dental|racao|pet|cao|caes|gato)\b/.test(
      qn
    );
  const wantsBulk = BULK_REGEX.test(qn);
  const normalizedPreferred = preferredBrand ? normalizeText(preferredBrand) : null;

  const scored = candidates
    .map((c) => {
      const nameNorm = normalizeText(c.name);
      const tokenHits = tokens.filter((t) => nameNorm.includes(t)).length;
      let score = (tokenHits / (tokens.length || 1)) * 60;

      if (normalizedPreferred && normalizeText(c.brand) === normalizedPreferred) {
        score += 30;
      }

      const bulkMatcher = isEggQuery ? EGG_BULK_REGEX : BULK_REGEX;
      if (!wantsBulk && bulkMatcher.test(nameNorm)) {
        score -= 40;
      }

      for (const modifier of UNWANTED_MODIFIERS) {
        if (nameNorm.includes(modifier) && !qn.includes(modifier)) {
          score -= 35;
        }
      }

      // Guardrail 1: Ovos (rejeita macarrão, bolo, chocolate, maionese, etc.)
      if (
        isEggQuery &&
        !EGG_DERIVATIVE_ALLOWED_IN_QUERY.some((w) => qn.includes(w)) &&
        (EGG_DERIVATIVES.some((d) => nameNorm.includes(d) && !qn.includes(d)) ||
          /\bpao\b/.test(nameNorm))
      ) {
        score -= 100;
      }

      // Guardrail 2: Hortifrúti in natura (rejeita sucos, refrescos, doces, limpeza, etc.)
      if (
        isFreshProduceQuery &&
        (NON_PRODUCE_BLOCKLIST.some((w) => nameNorm.includes(w) && !qn.includes(w)) ||
          NON_PRODUCE_WORD_REGEX.test(nameNorm))
      ) {
        score -= 100;
      }

      // Guardrail 3: Cortes bovinos (ex.: patinho não aceita carne suína/linguiça/etc.)
      if (isBeefQuery) {
        if (NON_BEEF_BLOCKLIST.some((w) => nameNorm.includes(w) && !qn.includes(w))) {
          score -= 100;
        }
        if (requestedBeefCut && !nameNorm.includes(requestedBeefCut)) {
          score -= 40;
        }
      }

      // Guardrail 4: Frango
      if (isChickenQuery) {
        if (NON_CHICKEN_BLOCKLIST.some((w) => nameNorm.includes(w) && !qn.includes(w))) {
          score -= 100;
        }
        if (qn.includes('sem osso') && nameNorm.includes('com osso')) {
          score -= 60;
        }
      }

      // Guardrail 5: Queijos
      if (
        isCheeseQuery &&
        NON_CHEESE_BLOCKLIST.some((w) => nameNorm.includes(w) && !qn.includes(w))
      ) {
        score -= 100;
      }

      // Guardrail 6: Higiene e Pet não vazam para busca de alimentos
      if (
        !isHygieneOrPetQuery &&
        NON_FOOD_HYGIENE_PET.some((w) => nameNorm.includes(w))
      ) {
        score -= 100;
      }

      if (requestedSize && nameNorm.includes(normalizeText(requestedSize.label))) {
        score += 10;
      }

      score -= c.effectivePriceCents / 10000;
      return { candidate: c, score };
    })
    .sort((a, b) => b.score - a.score);

  const top = scored[0];
  const selected = top && top.score >= 25 ? top.candidate : null;

  const brandCounts = new Map<string, number>();
  if (selected && selected.brand) {
    brandCounts.set(normalizeText(selected.brand), 1);
  }

  const seenAltIds = new Set<string>();
  const alternatives = scored
    .filter((x) => x.score >= 25 && (top ? x.score >= top.score - 35 : true))
    .map((x) => x.candidate)
    .filter((c) => {
      if (selected && c.skuId === selected.skuId) return false;
      if (seenAltIds.has(c.skuId)) return false;
      const brandKey = normalizeText(c.brand);
      if (brandKey) {
        const count = brandCounts.get(brandKey) ?? 0;
        if (count >= 2) return false;
        brandCounts.set(brandKey, count + 1);
      }
      seenAltIds.add(c.skuId);
      return true;
    })
    .slice(0, 14);

  const seenSugIds = new Set<string>();
  const suggestions = selected
    ? []
    : scored
        .filter((x) => x.score > -50)
        .map((x) => x.candidate)
        .filter((c) => {
          if (seenSugIds.has(c.skuId)) return false;
          seenSugIds.add(c.skuId);
          return true;
        })
        .slice(0, 3);

  return {
    selected,
    confidence: Math.max(0, Math.round(top?.score ?? 0)),
    alternatives,
    suggestions,
  };
}
