import type { ParsedListItem, ProductCandidate, RequestedSize } from '@cestavoa/shared';

export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const BULK_REGEX =
  /\b(fardo|fdo|caixa com\s+\d+|cx\.?\s*c\/\s?\d+|cx\.?\s*\d+\s*kg|caixa\s*\d+\s*kg|saco\s*(?:de\s*)?\d+\s*kg|saca\s*\d+|atacado|display|kit|c\/\s?\d{2,}|pack|\d{1,2}x)\b/i;
const EGG_BULK_REGEX = /\b(fardo|fdo|caixa com\s+\d+|atacado|display)\b/i;

const SIZE_OR_PACK_TOKEN_RE =
  /^(?:\d+(?:[.,]\d+)?(?:kg|g|gr|ml|l)?|bandeja|pacote|pct|caixa|cx|pote|lata|garrafa|vidro|unidade|un|maco|cabeca|cacho|pedaco|rolo|sache|tipo)$/;

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesToken(nameNorm: string, token: string): boolean {
  const sizeMatch = token.match(/^(\d+(?:[.,]\d+)?)(kg|g|gr|ml|l)$/);
  if (sizeMatch) {
    const num = escapeRegex(sizeMatch[1]);
    const unit = escapeRegex(sizeMatch[2]);
    return new RegExp(`(?:^|[^a-z0-9])${num}\\s*${unit}(?:$|[^a-z0-9])`).test(nameNorm);
  }

  let pattern = escapeRegex(token);
  if (/^[a-z]+$/.test(token)) {
    if (token.length >= 5 && /[oa]s?$/.test(token)) {
      const stem = escapeRegex(token.replace(/[oa]s?$/, ''));
      pattern = `${stem}[oa]s?`;
    } else if (token.length >= 4 && token.endsWith('s')) {
      const stem = escapeRegex(token.slice(0, -1));
      pattern = `${stem}s?`;
    } else if (token.length >= 3) {
      pattern = `${escapeRegex(token)}s?`;
    }
  }

  return new RegExp(`(?:^|[^a-z0-9])${pattern}(?:$|[^a-z0-9])`).test(nameNorm);
}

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
  /\b(bananas?|laranjas?|morangos?|abacates?|mamao|mamoes|melancias?|melao|meloes|abacaxis?|macas?|uvas?|limao|limoes|couves?|espinafres?|alfaces?|hortelas?|tomates?|cenouras?|cebolas?|alhos?|gengibres?|batatas?|brocolis|mangas?|peras?|kiwis?|abobrinhas?|chuchus?|pimentao|pimentoes|maracujas?|goiabas?|ameixas?|pessegos?|caquis?|tangerinas?|mexericas?|ponkans?|beterrabas?|pepinos?|berinjelas?|quiabos?|vagens?|repolhos?|ruculas?|agriaos?|agrioes|salsinhas?|cebolinhas?|coentros?|mandiocas?|inhames?|aboboras?|moranga)\b/;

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
  'frita',
  'congelada',
  'pre-frita',
  'triturado',
  'passa',
  'chips',
  'doce',
  'barra',
  'hidratante',
  'aromatizante',
  'odorizador',
  'palha',
  'macarrao',
  'lamen',
  'miojo',
  'massa',
  'leite',
  'shake',
  'creme',
  'mousse',
  'pudim',
  'sopa',
  'caldo',
  'ketchup',
  'catchup',
  'passata',
  'pelado',
  'seco',
  'conserva',
  'lata',
  'vidro',
  'sache',
  'compota',
  'calda',
  'licor',
  'vinho',
  'cerveja',
  'agua',
  'refrigerante',
  'torta',
  'pao',
  'salgadinho',
  'pipoca',
  'ninho',
  'achocolatado',
  'bebida',
  'lactea',
  'fermentado',
  'sabor',
  'ralado',
  'farinha',
  'fuba',
  'flocao',
  'oleo',
  'azeite',
  'manteiga',
  'margarina',
  'goiabada',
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
  'ninho',
  'cremosinho',
  'shake',
  'milkshake',
  'milk',
  'sabor',
  'leite',
  'lacte',
  'fermentado',
  'danone',
  'danoninho',
  'nesquik',
  'toddy',
  'toddynho',
  'chamyto',
  'yakult',
  'activia',
  'chandelle',
  'pudim',
  'flan',
  'mousse',
  'sobremesa',
  'recheio',
  'cobertura',
  'calda',
  'compota',
  'chantilly',
  'achocolatado',
  'vitamina',
  'composto',
  'smoothie',
  'macarrao',
  'instantaneo',
  'lamen',
  'miojo',
  'nissin',
  'massa',
  'espaguete',
  'talharim',
  'parafuso',
  'penne',
  'lasanha',
  'nhoque',
  'pizza',
  'pastel',
  'torta',
  'sopa',
  'creme',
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
  'passata',
  'pelado',
  'tomate seco',
  'sache',
  'bisnaga',
  'em conserva',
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
  'palha',
  'pre-frita',
  'pre frita',
  'mccain',
  'bem brasil',
  'frita',
  'palito',
  'salgadinho',
  'elma chips',
  'doritos',
  'cheetos',
  'ruffles',
  'lays',
  'pringles',
  'pipoca',
  'amendoim',
  'panetone',
  'brioche',
  'muffin',
  'cupcake',
  'rocambole',
  'marshmallow',
  'fini',
  'haribo',
  'pastilha',
  'bomboniere',
  'bombom',
  'trufa',
  'whey',
  'proteina',
  'suplemento',
  'capsula',
  'comprimido',
  'peruana',
  'farinha',
  'em po',
  'vinho',
  'cerveja',
  'chopp',
  'licor',
  'vodka',
  'gin',
  'espumante',
  'sidra',
  'aguardente',
  'cachaca',
  'caipirinha',
  'coquetel',
  'drink',
  'cafe',
  'cappuccino',
  'infusao',
  'mate',
  'kombucha',
  'h2oh',
  'aquarius',
  'schweppes',
  'fanta',
  'sprite',
  'guarana',
];

const NON_PRODUCE_WORD_REGEX =
  /\b(cha|chas|bala|balas|doce|doces|bolo|bolos|barra|barras|pet|po|pao|lata|vidro|suco|shake|mix|kit|seco|secos)\b/;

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
  'biscoito',
  'salgadinho',
  'sopa',
  'lamen',
  'miojo',
  'sabor',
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
  'lamen',
  'biscoito',
  'salgadinho',
  'sopa',
  'sabor',
  'racao',
  'caes',
  'gatos',
  'sache',
];

const NON_FLUID_MILK_BLOCKLIST = [
  'condensado',
  'em po',
  'creme de leite',
  'doce de leite',
  'leite de coco',
  'chocolate',
  'biscoito',
  'bolacha',
  'pao',
  'bolo',
  'achocolatado',
  'nesquik',
  'toddy',
  'toddynho',
  'shake',
  'cremosinho',
  'fermentado',
  'iogurte',
  'sabor',
  'aveia',
  'amendoa',
  'castanha',
];

const NON_COFFEE_BLOCKLIST = [
  'filtro',
  'coador',
  'cafeteira',
  'garrafa termica',
  'xicara',
  'caneca',
  'bala',
  'biscoito',
  'bolacha',
  'chocolate',
  'licor',
  'capsula',
  'cappuccino',
];

const NON_FISH_BLOCKLIST = [
  'racao',
  'gato',
  'gatos',
  'cao',
  'caes',
  'pet',
  'whiskas',
  'friskies',
  'molho para',
  'tempero',
  'caldo',
  'salgadinho',
];

const NON_GRAIN_DERIVATIVES = [
  'biscoito',
  'bebida',
  'farinha',
  'vinagre',
  'doce',
  'tempero',
  'caldo',
  'sopa',
];

const NON_BUTTER_BLOCKLIST = [
  'biscoito',
  'bolacha',
  'pipoca',
  'amendoim',
  'cacau',
  'karite',
  'hidratante',
  'sabonete',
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
  const productTokens = tokens.filter((t) => !SIZE_OR_PACK_TOKEN_RE.test(t));
  const scoringTokens = productTokens.length > 0 ? productTokens : tokens;

  const isEggQuery = /\bovos?\b/.test(qn);
  const isFreshProduceQuery =
    FRESH_PRODUCE_REGEX.test(qn) &&
    !PROCESSED_INTENT_IN_QUERY.some((w) => new RegExp(`\\b${w}\\b`).test(qn));
  const allowsLargeProduceWeight =
    /\b(melancia|abobora|moranga)\b/.test(qn) ||
    Boolean(requestedSize && requestedSize.unit === 'g' && requestedSize.value >= 5000);
  const isFluidMilkQuery =
    /\bleite\b/.test(qn) &&
    !/\b(condensado|em po|po|creme|doce|coco|vegetal|aveia|amendoa|soja|chocolate|biscoito|pao|sabor|fermentado|bebida lactea|achocolatado|shake)\b/.test(
      qn
    );
  const isCoffeeQuery =
    /\bcafe\b/.test(qn) &&
    !/\b(filtro|coador|cafeteira|capsula|cappuccino|bala|biscoito|chocolate|licor)\b/.test(qn);
  const isFishQuery = /\b(tilapia|salmao|merluza|bacalhau|sardinha|atum)\b/.test(qn);
  const isRiceQuery =
    /\barroz\b/.test(qn) &&
    !/\b(biscoito|bebida|farinha|vinagre|doce|tempero|caldo|sopa|leite)\b/.test(qn);
  const isBeanQuery =
    /\bfeijao\b/.test(qn) &&
    !/\b(biscoito|bebida|farinha|vinagre|doce|tempero|caldo|sopa)\b/.test(qn);
  const isButterQuery =
    /\bmanteiga\b/.test(qn) &&
    !/\b(couve|biscoito|pipoca|amendoim|cacau|karite|margarina)\b/.test(qn);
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
      const tokenHits = scoringTokens.filter((t) => matchesToken(nameNorm, t)).length;
      let score = (tokenHits / (scoringTokens.length || 1)) * 60;

      // Exige ao menos 1 token real do produto (impede match apenas por medida "1kg")
      if (productTokens.length > 0 && tokenHits === 0) {
        score -= 100;
      }

      if (normalizedPreferred && normalizeText(c.brand) === normalizedPreferred) {
        score += 30;
      }

      const bulkMatcher = isEggQuery ? EGG_BULK_REGEX : BULK_REGEX;
      if (!wantsBulk && bulkMatcher.test(nameNorm)) {
        score -= 40;
      }

      // Proteção contra pacotes de atacado (ex.: saco 10kg/25kg quando o usuário pediu 1kg)
      if (
        !wantsBulk &&
        requestedSize &&
        c.packSizeGramsOrMl &&
        requestedSize.unit === c.packSizeGramsOrMl.unit &&
        c.packSizeGramsOrMl.value > 0
      ) {
        if (c.packSizeGramsOrMl.value >= requestedSize.value * 4) {
          score -= 70;
        } else if (c.packSizeGramsOrMl.value >= requestedSize.value * 2.5) {
          score -= 30;
        }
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

      // Guardrail 2: Hortifrúti in natura (rejeita sucos, lácteos/shakes, massas, doces, líquidos, sacos >5kg)
      if (isFreshProduceQuery) {
        const isLiquidCandidate =
          c.packSizeGramsOrMl?.unit === 'ml' ||
          /\b\d+(?:[.,]\d+)?\s*(?:ml|l|litro|litros)\b/i.test(nameNorm);
        if (
          isLiquidCandidate ||
          NON_PRODUCE_BLOCKLIST.some((w) => nameNorm.includes(w) && !qn.includes(w)) ||
          NON_PRODUCE_WORD_REGEX.test(nameNorm)
        ) {
          score -= 100;
        }
        if (
          !wantsBulk &&
          !allowsLargeProduceWeight &&
          c.packSizeGramsOrMl?.unit === 'g' &&
          c.packSizeGramsOrMl.value >= 5000
        ) {
          score -= 70;
        }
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

      // Guardrail 7: Leite líquido (bloqueia condensado, em pó, cremosinho, achocolatado, biscoito)
      if (
        isFluidMilkQuery &&
        (NON_FLUID_MILK_BLOCKLIST.some((w) => nameNorm.includes(w) && !qn.includes(w)) ||
          /\bpo\b/.test(nameNorm))
      ) {
        score -= 100;
      }

      // Guardrail 8: Café (bloqueia filtros, xícaras, balas, biscoitos, cápsulas sem pedido)
      if (
        isCoffeeQuery &&
        NON_COFFEE_BLOCKLIST.some((w) => nameNorm.includes(w) && !qn.includes(w))
      ) {
        score -= 100;
      }

      // Guardrail 9: Peixes (bloqueia ração pet, temperos, salgadinhos)
      if (
        isFishQuery &&
        NON_FISH_BLOCKLIST.some((w) => nameNorm.includes(w) && !qn.includes(w))
      ) {
        score -= 100;
      }

      // Guardrail 10: Arroz e Feijão (bloqueia derivados não solicitados)
      if (
        (isRiceQuery || isBeanQuery) &&
        NON_GRAIN_DERIVATIVES.some((w) => nameNorm.includes(w) && !qn.includes(w))
      ) {
        score -= 100;
      }

      // Guardrail 11: Manteiga (bloqueia biscoitos, cosméticos e penaliza margarina)
      if (isButterQuery) {
        if (NON_BUTTER_BLOCKLIST.some((w) => nameNorm.includes(w) && !qn.includes(w))) {
          score -= 100;
        }
        if (nameNorm.includes('margarina')) {
          score -= 60;
        }
      }

      if (requestedSize && matchesToken(nameNorm, normalizeText(requestedSize.label))) {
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
        .filter((x) => x.score > 0)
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
