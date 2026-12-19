'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { UpgradeModal, type AccountStatus } from '../components/UpgradeModal';
import { FeedbackSection } from '../components/FeedbackSection';
import { ShowcaseCatalog, TrashSvg } from '../components/ShowcaseCatalog';
import { RecipesBonusSection } from '../components/RecipesBonusSection';
import {
  FALLBACK_SHOWCASE_ITEMS,
  SHOWCASE_CATEGORIES,
  WEEKLY_PRESETS,
  type ShowcaseCategory,
  type ShowcaseProduct,
} from '../data/presets';
import type { RecipeItem } from '../data/recipes';
import {
  captureUtmFromUrl,
  getStoredUtm,
  trackCartOutbound,
  trackCompare,
} from '../lib/analytics';

type StoreId = 'atacadao' | 'apoio' | 'supernosso';
type ThemeId = 'branco' | 'creme' | 'noturno';
type MainView = 'vitrine' | 'comparador' | 'receitas';

interface Candidate {
  skuId: string;
  name: string;
  brand: string;
  imageUrl?: string;
  effectivePriceCents: number;
  listPriceCents?: number;
  discountPercent?: number;
  normalizedUnitPriceLabel?: string;
}

interface MatchedRow {
  item: {
    id: string;
    rawText: string;
    quantity: number;
    unit?: string;
    searchQuery: string;
  };
  selected: Candidate | null;
  confidence: number;
  lowConfidence: boolean;
  alternatives: Candidate[];
  suggestions?: Candidate[];
  cartQuantity?: number;
  lineTotalCents: number;
}

interface StoreResult {
  storeId: StoreId;
  storeName: string;
  group: string;
  totalCents: number;
  matchedCount: number;
  totalItems: number;
  sameCoverage: boolean;
  shortCartUrl: string;
  rawCartUrl: string;
  minOrderCents: number;
  estimatedShippingCents: number;
  belowMinOrder: boolean;
  missingEstimatedCents: number;
  missingFallbackStoreName?: string | null;
  estimatedFullCents: number;
  shippingNote: string;
  matched: MatchedRow[];
}

interface SplitCartLeg {
  storeId: StoreId;
  storeName: string;
  itemCount: number;
  subtotalCents: number;
  estimatedShippingCents: number;
  belowMinOrder: boolean;
  minOrderCents: number;
  shortCartUrl: string;
  rawCartUrl: string;
  itemNames: string[];
}

interface SplitCartRecommendation {
  legs: [SplitCartLeg, SplitCartLeg];
  coveredCount: number;
  totalItems: number;
  itemsSubtotalCents: number;
  totalShippingCents: number;
  totalWithShippingCents: number;
  savingsVsBestSingleCents: number;
  netSavingsWithShippingCents: number;
  worthIt: boolean;
}

interface ComparisonPayload {
  comparisonId: string;
  cep: string;
  stores: StoreResult[];
  cheapestStoreId: StoreId | null;
  savingsCents: number;
  comparedAgainstStoreName?: string | null;
  savingsPercent?: number;
  savingsBasis?: 'full' | 'common_items';
  commonItemsCount?: number;
  splitRecommendation?: SplitCartRecommendation | null;
  accountStatus?: AccountStatus;
  quotedAt: string;
}

interface HistoryEntry {
  id: string;
  cep: string;
  rawText: string;
  itemCount: number;
  savingsCents: number;
  cheapestStoreName: string;
  createdAt: string;
}

function defaultAccountStatus(): AccountStatus {
  const d = new Date();
  const monthKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  return {
    accountId: 'local',
    email: null,
    authenticated: false,
    plan: 'free',
    trialUsed: false,
    trialEndsAt: null,
    trialDaysRemaining: 0,
    monthKey,
    comparisonsUsedThisMonth: 0,
    freeComparisonsLimit: 2,
    freeMaxItems: 10,
    activePixPassUntil: null,
    hasFullAccess: false,
    totalSavedCents: 0,
    comparisonsCount: 0,
  };
}

function countInputItems(text: string): number {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 2);
  if (lines.length === 1 && lines[0].includes(',')) {
    return lines[0]
      .split(',')
      .map((p) => p.trim())
      .filter((p) => p.length >= 2).length;
  }
  return lines.length;
}

interface ThemeTokens {
  label: string;
  pageBg: string;
  headerBg: string;
  cardBg: string;
  inputBg: string;
  tableHeadBg: string;
  border: string;
  divide: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  brandBadgeBg: string;
  brandTitle: string;
  heroPill: string;
  ctaPrimary: string;
  winnerCard: string;
  winnerAccent: string;
  winnerTitle: string;
  winnerSub: string;
  winnerButton: string;
  storeFirstCard: string;
  storeCard: string;
  presetBtn: string;
  savingsBanner: string;
  savingsPill: string;
  savingsHeading: string;
  savingsSub: string;
}

const THEMES: Record<ThemeId, ThemeTokens> = {
  branco: {
    label: '1. Branco Mercado',
    pageBg: 'bg-[#FFFFFF] text-[#0F172A]',
    headerBg: 'bg-[#FFFFFF]',
    cardBg: 'bg-[#FFFFFF] shadow-sm',
    inputBg: 'bg-[#F8FAFC] border-[#CBD5E1] text-[#0F172A]',
    tableHeadBg: 'bg-[#F8FAFC] text-[#475569]',
    border: 'border-[#E2E8F0]',
    divide: 'divide-[#F1F5F9]',
    textPrimary: 'text-[#0F172A]',
    textSecondary: 'text-[#334155]',
    textMuted: 'text-[#64748B]',
    brandBadgeBg: 'bg-[#15803D] text-white',
    brandTitle: 'text-[#14532D]',
    heroPill: 'bg-[#DCFCE7] text-[#166534]',
    ctaPrimary: 'bg-[#EA580C] hover:bg-[#C2410C] text-white',
    winnerCard: 'border-2 border-[#15803D] bg-[#F0FDF4] shadow-sm',
    winnerAccent: 'text-[#15803D]',
    winnerTitle: 'text-[#14532D]',
    winnerSub: 'text-[#166534]',
    winnerButton: 'bg-[#15803D] hover:bg-[#166534] text-white',
    storeFirstCard: 'border-[#15803D] bg-white shadow-md',
    storeCard: 'border-[#E2E8F0] bg-white',
    presetBtn: 'border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#0F172A]',
    savingsBanner:
      'border-2 border-[#15803D] bg-gradient-to-br from-[#F0FDF4] via-[#FFFFFF] to-[#DCFCE7]',
    savingsPill: 'bg-white border border-[#BBF7D0] text-[#14532D]',
    savingsHeading: 'text-[#14532D]',
    savingsSub: 'text-[#166534]',
  },
  creme: {
    label: '2. Feira Creme',
    pageBg: 'bg-[#FAF8F4] text-[#1C1917]',
    headerBg: 'bg-[#FFFDF9]',
    cardBg: 'bg-[#FFFDF9]',
    inputBg: 'bg-[#FAF8F4] border-[#D6D3CD] text-[#1C1917]',
    tableHeadBg: 'bg-[#FAF8F4] text-[#57534E]',
    border: 'border-[#E7E2D8]',
    divide: 'divide-[#EFEAE0]',
    textPrimary: 'text-[#1C1917]',
    textSecondary: 'text-[#57534E]',
    textMuted: 'text-[#78716C]',
    brandBadgeBg: 'bg-[#15803D] text-white',
    brandTitle: 'text-[#14532D]',
    heroPill: 'bg-[#FFEDD5] text-[#C2410C]',
    ctaPrimary: 'bg-[#EA580C] hover:bg-[#C2410C] text-white',
    winnerCard: 'border-2 border-[#15803D] bg-[#ECFDF5]',
    winnerAccent: 'text-[#15803D]',
    winnerTitle: 'text-[#14532D]',
    winnerSub: 'text-[#166534]',
    winnerButton: 'bg-[#15803D] hover:bg-[#166534] text-white',
    storeFirstCard: 'border-[#15803D] bg-white shadow-sm',
    storeCard: 'border-[#E7E2D8] bg-[#FFFDF9]',
    presetBtn: 'border-[#E7E2D8] bg-[#FAF8F4] hover:bg-[#F3EFE6] text-[#1C1917]',
    savingsBanner:
      'border-2 border-[#15803D] bg-gradient-to-br from-[#ECFDF5] via-[#F0FDF4] to-[#DCFCE7]',
    savingsPill: 'bg-white/90 border border-[#BBF7D0] text-[#14532D]',
    savingsHeading: 'text-[#14532D]',
    savingsSub: 'text-[#166534]',
  },
  noturno: {
    label: '3. Grafite Pro',
    pageBg: 'bg-[#0B1120] text-[#F8FAFC]',
    headerBg: 'bg-[#111827]',
    cardBg: 'bg-[#111827]',
    inputBg: 'bg-[#1E293B] border-[#334155] text-[#F8FAFC]',
    tableHeadBg: 'bg-[#1E293B] text-[#94A3B8]',
    border: 'border-[#334155]',
    divide: 'divide-[#1E293B]',
    textPrimary: 'text-[#F8FAFC]',
    textSecondary: 'text-[#CBD5E1]',
    textMuted: 'text-[#94A3B8]',
    brandBadgeBg: 'bg-[#10B981] text-[#022C22]',
    brandTitle: 'text-[#F8FAFC]',
    heroPill: 'bg-[#F97316]/20 text-[#FB923C]',
    ctaPrimary: 'bg-[#F97316] hover:bg-[#EA580C] text-white',
    winnerCard: 'border-2 border-[#10B981] bg-[#064E3B]/45',
    winnerAccent: 'text-[#34D399]',
    winnerTitle: 'text-[#F8FAFC]',
    winnerSub: 'text-[#A7F3D0]',
    winnerButton: 'bg-[#10B981] hover:bg-[#059669] text-[#022C22]',
    storeFirstCard: 'border-[#10B981] bg-[#1E293B] shadow-md',
    storeCard: 'border-[#334155] bg-[#111827]',
    presetBtn: 'border-[#334155] bg-[#1E293B] hover:bg-[#334155] text-[#F8FAFC]',
    savingsBanner:
      'border-2 border-[#10B981] bg-gradient-to-br from-[#064E3B]/70 via-[#0F172A] to-[#1E293B]',
    savingsPill: 'bg-[#0B1120]/70 border border-[#10B981]/40 text-[#F8FAFC]',
    savingsHeading: 'text-[#F8FAFC]',
    savingsSub: 'text-[#6EE7B7]',
  },
};

const PRESETS: Record<string, { label: string; text: string }> = {
  semana: {
    label: 'Lista da Semana',
    text: '5 caixas de leite integral\n1 arroz branco 5kg\n1 feijao carioca 1kg\n1kg banana prata\n1 cafe 500g\n1 azeite extra virgem 500ml',
  },
  basica: {
    label: 'Cesta Básica BH',
    text: '3 caixas de leite integral\n2 arroz branco 5kg\n1 feijao carioca 1kg\n1kg banana prata\n2 cafe 500g\n2 oleo de soja 900ml',
  },
};

function brl(cents: number): string {
  return 'R$ ' + (cents / 100).toFixed(2).replace('.', ',');
}

function formatItemNameWithoutQty(item: MatchedRow['item']): string {
  const raw = item.rawText.trim();
  const startsWithWeight = /^\d+(?:[.,]\d+)?\s*(?:kg|g|gr|gramas|l|ml|litros)\b/i.test(raw);
  if (startsWithWeight) {
    return raw;
  }
  const stripped = raw.replace(/^\d+\s*(?:[x×]\s*)?(?:de\s+)?/i, '').trim();
  return stripped || raw;
}

function syncRawTextLineQuantity(currentRawText: string, rowIndex: number, nextQty: number): string {
  const lines = currentRawText.split(/\r?\n/);
  let nonEmptyIdx = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (trimmed.length < 2) continue;
    if (lines.length === 1 && /[,;]/.test(trimmed)) {
      return currentRawText;
    }
    if (nonEmptyIdx === rowIndex) {
      if (/^\d+(?:[.,]\d+)?\s*(?:kg|g|gr|gramas|l|ml|litros)\b/i.test(trimmed)) {
        return currentRawText;
      }
      if (/^\d+\s+/.test(trimmed)) {
        lines[i] = trimmed.replace(/^\d+\s+/, `${nextQty} `);
      } else {
        lines[i] = `${nextQty} ${trimmed}`;
      }
      return lines.join('\n');
    }
    nonEmptyIdx += 1;
  }
  return currentRawText;
}

function removeRawTextLine(currentRawText: string, rowIndex: number): string {
  const lines = currentRawText.split(/\r?\n/);
  let nonEmptyIdx = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (trimmed.length < 2) continue;
    if (lines.length === 1 && /[,;]/.test(trimmed)) {
      const parts = trimmed.split(/[,;]/).map((p) => p.trim()).filter((p) => p.length >= 2);
      parts.splice(rowIndex, 1);
      return parts.join('\n');
    }
    if (nonEmptyIdx === rowIndex) {
      lines.splice(i, 1);
      return lines.join('\n');
    }
    nonEmptyIdx += 1;
  }
  return currentRawText;
}

function QuantityControl({
  value,
  label,
  borderClass,
  inputBgClass,
  onChange,
  onRemove,
}: {
  value: number;
  label: string;
  borderClass: string;
  inputBgClass: string;
  onChange: (nextQty: number) => void;
  onRemove: () => void;
}) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  return (
    <div
      className={`inline-flex items-center rounded-lg border overflow-hidden ${borderClass} ${inputBgClass}`}
      aria-label={`Quantidade de ${label}`}
    >
      <button
        type="button"
        onClick={() => {
          if (value <= 1) onRemove();
          else onChange(value - 1);
        }}
        aria-label={value <= 1 ? `Zerar e excluir ${label}` : `Diminuir quantidade de ${label}`}
        title={value <= 1 ? 'Zerar e excluir item' : 'Diminuir quantidade'}
        className="w-6 h-6 flex items-center justify-center font-bold hover:bg-black/5 cursor-pointer"
      >
        −
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={50}
        value={draft}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          const parsed = parseInt(raw, 10);
          if (parsed === 0) {
            onRemove();
            return;
          }
          if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 50) {
            onChange(parsed);
          }
        }}
        onBlur={() => {
          const parsed = parseInt(draft, 10);
          if (parsed === 0) {
            onRemove();
          } else if (!Number.isFinite(parsed) || parsed < 1) {
            setDraft(String(value));
          } else if (parsed > 50) {
            setDraft('50');
            onChange(50);
          } else {
            setDraft(String(parsed));
          }
        }}
        aria-label={`Editar quantidade de ${label}`}
        className="w-8 h-6 text-center text-xs font-bold bg-transparent outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button
        type="button"
        disabled={value >= 50}
        onClick={() => onChange(Math.min(50, value + 1))}
        aria-label={`Aumentar quantidade de ${label}`}
        className="w-6 h-6 flex items-center justify-center font-bold hover:bg-black/5 disabled:opacity-35 cursor-pointer"
      >
        +
      </button>
    </div>
  );
}

function buildDemoComparison(cep: string, rawText: string): ComparisonPayload {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 2);

  const catalog = [
    {
      match: 'leite',
      qty: 5,
      atacadao: [
        { skuId: '32346', name: 'Leite Longa Vida Italac Integral 1L', brand: 'Italac', effectivePriceCents: 459 },
        { skuId: '32839', name: 'Leite Longa Vida Piracanjuba Integral 1L', brand: 'Piracanjuba', effectivePriceCents: 519 },
        { skuId: '32900', name: 'Leite UHT Itambé Integral 1L', brand: 'Itambé', effectivePriceCents: 529 },
      ],
      apoio: [
        { skuId: '15275', name: 'Leite Longa Vida Ita Integral 1L', brand: 'Ita', effectivePriceCents: 489 },
        { skuId: '15296', name: 'Leite UHT Integral Itambé 1L', brand: 'Itambé', effectivePriceCents: 599 },
      ],
      supernosso: [
        { skuId: '4823', name: 'Leite Longa Vida Porto Alegre Integral 1L', brand: 'Porto Alegre', effectivePriceCents: 499 },
        { skuId: '17808', name: 'Leite UHT Integral Itambé 1L', brand: 'Itambé', effectivePriceCents: 619 },
      ],
    },
    {
      match: 'arroz',
      qty: 1,
      atacadao: [
        { skuId: 'at-arr-1', name: 'Arroz Branco Camil Tipo 1 5kg', brand: 'Camil', effectivePriceCents: 2190 },
        { skuId: 'at-arr-2', name: 'Arroz Prato Fino Tipo 1 5kg', brand: 'Prato Fino', effectivePriceCents: 2790 },
      ],
      apoio: [
        { skuId: '120152', name: 'Arroz Mangiare Longo Fino 5kg', brand: 'Mangiare', effectivePriceCents: 1899 },
        { skuId: '8140', name: 'Arroz Branco Camil Tipo 1 5kg', brand: 'Camil', effectivePriceCents: 2299 },
      ],
      supernosso: [
        { skuId: 'sn-arr-1', name: 'Arroz Camil Tipo 1 5kg', brand: 'Camil', effectivePriceCents: 2490 },
        { skuId: 'sn-arr-2', name: 'Arroz Prato Fino 5kg', brand: 'Prato Fino', effectivePriceCents: 3190 },
      ],
    },
    {
      match: 'banana',
      qty: 1,
      atacadao: [{ skuId: 'at-ban-1', name: 'Banana Prata 1kg', brand: 'Hortifruti', effectivePriceCents: 699 }],
      apoio: [{ skuId: '25659', name: 'Banana Prata 800g (unitMultiplier 0.8)', brand: 'Hortifruti', effectivePriceCents: 399 }],
      supernosso: [{ skuId: '44468', name: 'Banana Prata Sn 1Kg', brand: 'Super Nosso', effectivePriceCents: 799 }],
    },
  ];

  const makeRows = (storeId: StoreId): MatchedRow[] =>
    lines.map((line, idx) => {
      const lower = line.toLowerCase();
      const qtyMatch = line.match(/^(\d+)\s+/);
      const found = catalog.find((c) => lower.includes(c.match));
      const qty = qtyMatch ? parseInt(qtyMatch[1], 10) : 1;
      const list = found
        ? found[storeId]
        : [
            {
              skuId: `${storeId}-gen-${idx}`,
              name: line,
              brand: storeId === 'atacadao' ? 'Marca Econômica' : 'Marca Seleção',
              effectivePriceCents: storeId === 'atacadao' ? 990 : storeId === 'apoio' ? 1050 : 1190,
            },
          ];

      const selected = list[0];
      return {
        item: { id: `demo-${idx}`, rawText: line, quantity: qty, searchQuery: line },
        selected,
        confidence: 88,
        lowConfidence: false,
        alternatives: list.slice(1),
        lineTotalCents: selected.effectivePriceCents * qty,
      };
    });

  const defs: Array<{
    id: StoreId;
    name: string;
    group: string;
    baseCheckout: string;
    sc: string;
    minOrderCents: number;
    estimatedShippingCents: number;
  }> = [
    {
      id: 'atacadao',
      name: 'Atacadão',
      group: 'Grupo Carrefour Brasil',
      baseCheckout: 'https://secure.atacadao.com.br',
      sc: '1',
      minOrderCents: 10000,
      estimatedShippingCents: 1990,
    },
    {
      id: 'apoio',
      name: 'Apoio Entrega',
      group: 'Grupo Super Nosso',
      baseCheckout: 'https://www.apoioentrega.com',
      sc: '5',
      minOrderCents: 15000,
      estimatedShippingCents: 1990,
    },
    {
      id: 'supernosso',
      name: 'Super Nosso',
      group: 'Grupo Super Nosso',
      baseCheckout: 'https://www.supernosso.com',
      sc: '1',
      minOrderCents: 10000,
      estimatedShippingCents: 1490,
    },
  ];

  const stores: StoreResult[] = defs
    .map((d) => {
      const matched = makeRows(d.id);
      const totalCents = matched.reduce((s, r) => s + r.lineTotalCents, 0);
      const rawCartUrl =
        `${d.baseCheckout}/checkout/cart/add?` +
        matched.map((m) => `sku=${m.selected?.skuId}&qty=${m.item.quantity}&seller=1`).join('&') +
        `&sc=${d.sc}`;
      return {
        storeId: d.id,
        storeName: d.name,
        group: d.group,
        totalCents,
        matchedCount: matched.length,
        totalItems: matched.length,
        sameCoverage: true,
        shortCartUrl: rawCartUrl,
        rawCartUrl,
        minOrderCents: d.minOrderCents,
        estimatedShippingCents: d.estimatedShippingCents,
        belowMinOrder: d.minOrderCents > 0 && totalCents < d.minOrderCents,
        missingEstimatedCents: 0,
        missingFallbackStoreName: null,
        estimatedFullCents: totalCents,
        shippingNote: 'Frete e pedido mínimo confirmados no checkout',
        matched,
      };
    })
    .sort((a, b) => a.totalCents - b.totalCents);

  const cheapest = stores[0];
  const priciest = stores[stores.length - 1];
  const savingsCents = cheapest && priciest ? priciest.totalCents - cheapest.totalCents : 0;
  const savingsPercent =
    priciest && priciest.totalCents > 0 ? Math.round((savingsCents / priciest.totalCents) * 100) : 0;

  // Calcula split demo entre os 2 mais baratos quando houver 2+ itens
  let splitRecommendation: SplitCartRecommendation | null = null;
  if (stores.length >= 2 && cheapest && stores[1]) {
    const legAItems: MatchedRow[] = [];
    const legBItems: MatchedRow[] = [];
    for (const row of cheapest.matched) {
      const altRow = stores[1].matched.find((m) => m.item.id === row.item.id);
      if (altRow && altRow.lineTotalCents < row.lineTotalCents) legBItems.push(altRow);
      else legAItems.push(row);
    }
    if (legAItems.length > 0 && legBItems.length > 0) {
      const subA = legAItems.reduce((s, r) => s + r.lineTotalCents, 0);
      const subB = legBItems.reduce((s, r) => s + r.lineTotalCents, 0);
      const itemsSubtotalCents = subA + subB;
      const totalShippingCents =
        cheapest.estimatedShippingCents + stores[1].estimatedShippingCents;
      const totalWithShippingCents = itemsSubtotalCents + totalShippingCents;
      const savingsVsBestSingleCents = Math.max(0, cheapest.totalCents - itemsSubtotalCents);
      const netSavingsWithShippingCents =
        cheapest.totalCents + cheapest.estimatedShippingCents - totalWithShippingCents;
      splitRecommendation = {
        legs: [
          {
            storeId: cheapest.storeId,
            storeName: cheapest.storeName,
            itemCount: legAItems.length,
            subtotalCents: subA,
            estimatedShippingCents: cheapest.estimatedShippingCents,
            belowMinOrder: subA < cheapest.minOrderCents,
            minOrderCents: cheapest.minOrderCents,
            shortCartUrl: cheapest.shortCartUrl,
            rawCartUrl: cheapest.rawCartUrl,
            itemNames: legAItems.map((r) => r.item.rawText),
          },
          {
            storeId: stores[1].storeId,
            storeName: stores[1].storeName,
            itemCount: legBItems.length,
            subtotalCents: subB,
            estimatedShippingCents: stores[1].estimatedShippingCents,
            belowMinOrder: subB < stores[1].minOrderCents,
            minOrderCents: stores[1].minOrderCents,
            shortCartUrl: stores[1].shortCartUrl,
            rawCartUrl: stores[1].rawCartUrl,
            itemNames: legBItems.map((r) => r.item.rawText),
          },
        ],
        coveredCount: cheapest.matchedCount,
        totalItems: cheapest.totalItems,
        itemsSubtotalCents,
        totalShippingCents,
        totalWithShippingCents,
        savingsVsBestSingleCents,
        netSavingsWithShippingCents,
        worthIt: netSavingsWithShippingCents >= 1000,
      };
    }
  }

  return {
    comparisonId: 'demo-local',
    cep,
    stores,
    cheapestStoreId: cheapest?.storeId ?? null,
    savingsCents,
    comparedAgainstStoreName: priciest?.storeName ?? null,
    savingsPercent,
    savingsBasis: 'full',
    commonItemsCount: cheapest?.matchedCount ?? 0,
    splitRecommendation,
    quotedAt: new Date().toISOString(),
  };
}

export default function HomePage() {
  const [themeId, setThemeId] = useState<ThemeId>('branco');
  const [activeView, setActiveView] = useState<MainView>('vitrine');
  const [activeCategory, setActiveCategory] = useState<'Todos' | ShowcaseCategory>('Todos');
  const [basket, setBasket] = useState<Record<string, number>>({});
  const [visualBrandItemId, setVisualBrandItemId] = useState<string | null>(null);
  const [failedRowImages, setFailedRowImages] = useState<Record<string, boolean>>({});
  const [cep, setCep] = useState('30130-010');
  const [rawText, setRawText] = useState(PRESETS.semana.text);
  const [loading, setLoading] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [progress, setProgress] = useState<{
    percent: number;
    lineCount: number;
    message: string;
    storeProgress: Record<string, { name: string; done: number; total: number }>;
  } | null>(null);
  const [offlineDemo, setOfflineDemo] = useState(true);
  const [includeShipping, setIncludeShipping] = useState(false);
  const [reportedKeys, setReportedKeys] = useState<Record<string, boolean>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [clientId, setClientId] = useState<string>('web-anon');
  const [savedEmail, setSavedEmail] = useState<string | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [accountStatus, setAccountStatus] = useState<AccountStatus>(() => defaultAccountStatus());
  const [localSavedCents, setLocalSavedCents] = useState(0);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeModalMode, setUpgradeModalMode] = useState<'login' | 'trial' | 'plans'>('trial');
  const [upgradeBlockMessage, setUpgradeBlockMessage] = useState<string | null>(null);
  const [lastLoggedOutEmail, setLastLoggedOutEmail] = useState<string | null>(null);
  const [loggedOutBannerVisible, setLoggedOutBannerVisible] = useState(false);
  const [brandSearchItemId, setBrandSearchItemId] = useState<string | null>(null);
  const [brandSearchQuery, setBrandSearchQuery] = useState('');
  const [brandSearchLoading, setBrandSearchLoading] = useState(false);
  const [brandSearchResults, setBrandSearchResults] = useState<Candidate[] | null>(null);
  const [brandSearchError, setBrandSearchError] = useState<string | null>(null);
  const [quickAddText, setQuickAddText] = useState('');
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const qtyReqSeqRef = useRef<Record<string, number>>({});
  const [result, setResult] = useState<ComparisonPayload>(() =>
    buildDemoComparison('30130010', PRESETS.semana.text)
  );
  const [selectedStoreId, setSelectedStoreId] = useState<StoreId | null>(
    () => result.stores[0]?.storeId ?? null
  );

  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

  useEffect(() => {
    const saved = window.localStorage.getItem('cestavoa_theme') as ThemeId | null;
    if (saved && saved in THEMES) {
      setThemeId(saved);
    }

    let cid = window.localStorage.getItem('cestavoa_client_id');
    if (!cid) {
      cid =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      window.localStorage.setItem('cestavoa_client_id', cid);
    }
    setClientId(cid);

    const email = window.localStorage.getItem('cestavoa_email');
    if (email) setSavedEmail(email);

    const token = window.localStorage.getItem('cestavoa_session_token');
    if (token) setSessionToken(token);

    try {
      const cachedAccRaw = window.localStorage.getItem('cestavoa_account_status');
      if (cachedAccRaw) {
        const parsedAcc = JSON.parse(cachedAccRaw) as AccountStatus;
        if (parsedAcc && parsedAcc.accountId) {
          setAccountStatus(parsedAcc);
        }
      }
    } catch {
      // ignora cache de conta inválido
    }

    try {
      const lastRaw = window.localStorage.getItem('cestavoa_last_comparison');
      if (lastRaw) {
        const parsedLast = JSON.parse(lastRaw) as {
          cep?: string;
          rawText?: string;
          result?: ComparisonPayload;
          selectedStoreId?: StoreId | null;
          offlineDemo?: boolean;
        };
        if (parsedLast.cep) setCep(parsedLast.cep);
        if (parsedLast.rawText) setRawText(parsedLast.rawText);
        if (parsedLast.result?.stores?.length) {
          setResult(parsedLast.result);
          setSelectedStoreId(
            parsedLast.selectedStoreId ?? parsedLast.result.stores[0]?.storeId ?? null
          );
          if (typeof parsedLast.offlineDemo === 'boolean') {
            setOfflineDemo(parsedLast.offlineDemo);
          }
        }
      }
    } catch {
      // ignora cache de comparação inválido
    }

    setMounted(true);

    const savedCentsRaw = Number(window.localStorage.getItem('cestavoa_total_saved_cents') ?? '0');
    if (Number.isFinite(savedCentsRaw) && savedCentsRaw > 0) {
      setLocalSavedCents(savedCentsRaw);
    }

    try {
      const histRaw = window.localStorage.getItem('cestavoa_history');
      if (histRaw) {
        const parsedHist = JSON.parse(histRaw) as HistoryEntry[];
        if (Array.isArray(parsedHist)) {
          setHistory(parsedHist.slice(0, 5));
        }
      }
    } catch {
      // ignora histórico inválido
    }

    const syncAccountStatus = async (attempt = 0): Promise<void> => {
      try {
        const r = await fetch(`${apiBase}/v1/account/status`, {
          headers: {
            'x-cestavoa-client': cid!,
            ...(token ? { 'x-cestavoa-session': token } : {}),
            ...(email ? { 'x-cestavoa-email': email } : {}),
          },
        });
        if (!r.ok) {
          if (attempt < 1) {
            window.setTimeout(() => void syncAccountStatus(attempt + 1), 2500);
          }
          return;
        }
        const data = (await r.json()) as { status?: AccountStatus };
        setOfflineDemo(false);
        if (data?.status) {
          setAccountStatus(data.status);
          window.localStorage.setItem('cestavoa_account_status', JSON.stringify(data.status));
          if (data.status.email) {
            setSavedEmail(data.status.email);
            window.localStorage.setItem('cestavoa_email', data.status.email);
          }
          if (data.status.totalSavedCents > savedCentsRaw) {
            window.localStorage.setItem(
              'cestavoa_total_saved_cents',
              String(data.status.totalSavedCents)
            );
            setLocalSavedCents(data.status.totalSavedCents);
          }
        }
      } catch {
        if (attempt < 1) {
          window.setTimeout(() => void syncAccountStatus(attempt + 1), 2500);
        }
      }
    };
    void syncAccountStatus();

    try {
      if (!window.sessionStorage.getItem('cestavoa_visit_logged')) {
        window.sessionStorage.setItem('cestavoa_visit_logged', '1');
        const utm = captureUtmFromUrl() ?? getStoredUtm();
        fetch(`${apiBase}/v1/analytics/visit`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-cestavoa-client': cid,
          },
          body: JSON.stringify({
            path: window.location.pathname,
            referrer: document.referrer || undefined,
            ...(utm?.utmSource ? { utmSource: utm.utmSource } : {}),
            ...(utm?.utmMedium ? { utmMedium: utm.utmMedium } : {}),
            ...(utm?.utmCampaign ? { utmCampaign: utm.utmCampaign } : {}),
            ...(utm?.utmContent ? { utmContent: utm.utmContent } : {}),
            ...(utm?.utmTerm ? { utmTerm: utm.utmTerm } : {}),
          }),
        }).catch(() => undefined);
      }
    } catch {
      // ignora erro de analytics
    }
  }, [apiBase]);

  useEffect(() => {
    if (!mounted) return;
    try {
      if (accountStatus.accountId && accountStatus.accountId !== 'local') {
        window.localStorage.setItem('cestavoa_account_status', JSON.stringify(accountStatus));
      }
    } catch {
      // ignora quota
    }
  }, [mounted, accountStatus]);

  useEffect(() => {
    if (!mounted) return;
    try {
      if (result.comparisonId !== 'demo-local' || rawText !== PRESETS.semana.text) {
        window.localStorage.setItem(
          'cestavoa_last_comparison',
          JSON.stringify({ cep, rawText, result, selectedStoreId, offlineDemo })
        );
      }
    } catch {
      // ignora quota
    }
  }, [mounted, cep, rawText, result, selectedStoreId, offlineDemo]);

  useEffect(() => {
    if (!loading) return;
    const start = Date.now();
    setElapsedSec(0);
    const id = window.setInterval(() => {
      setElapsedSec((Date.now() - start) / 1000);
    }, 100);
    return () => window.clearInterval(id);
  }, [loading]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  function selectTheme(id: ThemeId) {
    setThemeId(id);
    window.localStorage.setItem('cestavoa_theme', id);
  }

  const theme = THEMES[themeId];
  const liveItemCount = useMemo(() => countInputItems(rawText), [rawText]);
  const totalAccumulatedSavedCents = Math.max(localSavedCents, accountStatus.totalSavedCents);

  function buildAuthHeaders(extraEmail?: string | null): Record<string, string> {
    const effectiveEmail = extraEmail ?? savedEmail;
    return {
      'Content-Type': 'application/json',
      'x-cestavoa-client': clientId,
      ...(sessionToken ? { 'x-cestavoa-session': sessionToken } : {}),
      ...(effectiveEmail ? { 'x-cestavoa-email': effectiveEmail } : {}),
    };
  }

  async function handleLogout() {
    const prevEmail = accountStatus.email ?? savedEmail;
    if (sessionToken) {
      await fetch(`${apiBase}/v1/auth/logout`, {
        method: 'POST',
        headers: { 'x-cestavoa-session': sessionToken },
      }).catch(() => undefined);
    }
    window.localStorage.removeItem('cestavoa_session_token');
    window.localStorage.removeItem('cestavoa_email');
    window.localStorage.removeItem('cestavoa_account_status');
    setSessionToken(null);
    setSavedEmail(null);
    setLastLoggedOutEmail(prevEmail);
    setLoggedOutBannerVisible(true);
    fetch(`${apiBase}/v1/account/status`, {
      headers: { 'x-cestavoa-client': clientId },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { status?: AccountStatus } | null) => {
        if (data?.status) setAccountStatus(data.status);
      })
      .catch(() => setAccountStatus(defaultAccountStatus()));
  }

  function recordHistoryAndSavings(
    payload: ComparisonPayload,
    cleanCep: string,
    comparedRawText?: string
  ) {
    const usedText = (comparedRawText ?? rawText).trim();
    if (payload.savingsCents > 0) {
      const nextSaved = Math.max(
        localSavedCents + payload.savingsCents,
        payload.accountStatus?.totalSavedCents ?? 0
      );
      setLocalSavedCents(nextSaved);
      window.localStorage.setItem('cestavoa_total_saved_cents', String(nextSaved));
    }

    const cheapestName = payload.stores[0]?.storeName ?? 'Mercado';
    const entry: HistoryEntry = {
      id: payload.comparisonId,
      cep: cleanCep,
      rawText: usedText,
      itemCount: countInputItems(usedText),
      savingsCents: payload.savingsCents,
      cheapestStoreName: cheapestName,
      createdAt: payload.quotedAt,
    };

    setHistory((prev) => {
      const filtered = prev.filter((h) => h.rawText !== entry.rawText || h.cep !== entry.cep);
      const next = [entry, ...filtered].slice(0, 5);
      window.localStorage.setItem('cestavoa_history', JSON.stringify(next));
      return next;
    });

    const firstLine = usedText.split(/\r?\n/)[0]?.slice(0, 32) ?? 'Minha lista';
    fetch(`${apiBase}/v1/lists`, {
      method: 'POST',
      headers: buildAuthHeaders(),
      body: JSON.stringify({
        userId: clientId,
        name: firstLine,
        rawText: usedText,
      }),
    }).catch(() => undefined);
  }

  const quotedTime = useMemo(() => {
    if (!mounted) return '';
    return new Date(result.quotedAt).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [mounted, result.quotedAt]);

  const freshnessLabel = useMemo(() => {
    if (!mounted) return 'Atualizado';
    const diffMin = Math.max(0, Math.floor((nowMs - new Date(result.quotedAt).getTime()) / 60000));
    if (diffMin < 1) return 'Atualizado agora';
    if (diffMin < 60) return `Atualizado há ${diffMin} min`;
    const hours = Math.floor(diffMin / 60);
    return `Atualizado há ${hours}h`;
  }, [mounted, nowMs, result.quotedAt]);

  function handleShowcaseQtyChange(item: ShowcaseProduct, nextQty: number) {
    setBasket((prev) => {
      const next = { ...prev };
      if (nextQty <= 0) {
        delete next[item.id];
      } else {
        next[item.id] = Math.min(50, nextQty);
      }
      return next;
    });
  }

  function buildTextFromBasket(currentBasket: Record<string, number>): string {
    const lines: string[] = [];
    for (const seed of FALLBACK_SHOWCASE_ITEMS) {
      const qty = currentBasket[seed.id] ?? 0;
      if (qty <= 0) continue;
      if (/^\d+\s+/.test(seed.listLine)) {
        lines.push(seed.listLine.replace(/^\d+\s+/, `${qty} `));
      } else {
        lines.push(qty > 1 ? `${qty}x ${seed.listLine}` : seed.listLine);
      }
    }
    return lines.join('\n');
  }

  function handleCompareBasket() {
    const generated = buildTextFromBasket(basket);
    if (!generated) return;
    setRawText(generated);
    setActiveView('comparador');
    void handleCompare(false, generated);
  }

  function scrollToResults() {
    window.setTimeout(() => {
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }

  function handleSelectWeeklyPreset(text: string, autoCompare = true) {
    setRawText(text);
    setActiveView('comparador');
    if (autoCompare) {
      void handleCompare(false, text);
      scrollToResults();
    }
  }

  function handleQuickAddItem(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = quickAddText.trim();
    if (cleaned.length < 2) return;
    const nextText = rawText.trim().length > 0 ? `${rawText.trim()}\n${cleaned}` : cleaned;
    setRawText(nextText);
    setQuickAddText('');
    setActiveView('comparador');
    void handleCompare(false, nextText);
  }

  function handleUseRecipeList(recipe: RecipeItem, mode: 'replace' | 'append') {
    const recipeText = recipe.ingredients.join('\n');
    const nextText =
      mode === 'append' && rawText.trim().length > 0
        ? `${rawText.trim()}\n${recipeText}`
        : recipeText;
    setRawText(nextText);
    setActiveView('comparador');
    if (mode === 'replace') {
      void handleCompare(false, nextText);
    }
  }

  async function handleCompare(bypassCache = false, overrideText?: string) {
    const effectiveText = overrideText ?? rawText;
    const cleanCep = cep.replace(/\D/g, '');
    if (cleanCep.length !== 8) {
      setErrorMsg('Informe um CEP válido com 8 dígitos (ex.: 30130-010).');
      return;
    }

    const lineCount = Math.max(
      1,
      effectiveText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length >= 2).length
    );

    if (!accountStatus.hasFullAccess && lineCount > accountStatus.freeMaxItems && !accountStatus.trialUsed) {
      setUpgradeBlockMessage(
        `Sua lista tem ${lineCount} itens! Cadastre seu e-mail grátis para liberar 7 dias com todos os recursos — listas ilimitadas, divisão em 2 mercados e 56 receitas bônus.`
      );
      setUpgradeModalMode('trial');
      setUpgradeModalOpen(true);
      return;
    }

    setErrorMsg(null);
    setLoading(true);
    setProgress({
      percent: 2,
      lineCount,
      message: 'Conectando nos 3 mercados em paralelo...',
      storeProgress: {
        atacadao: { name: 'Atacadão', done: 0, total: lineCount },
        apoio: { name: 'Apoio Entrega', done: 0, total: lineCount },
        supernosso: { name: 'Super Nosso', done: 0, total: lineCount },
      },
    });

    try {
      let streamedResult: ComparisonPayload | null = null;
      const streamRes = await fetch(`${apiBase}/v1/match/stream`, {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          cep: cleanCep,
          rawText: effectiveText,
          bypassCache,
          userId: clientId,
        }),
      });

      if (streamRes.status === 402) {
        const quotaBody = (await streamRes.json().catch(() => ({}))) as {
          error?: string;
          status?: AccountStatus;
        };
        if (quotaBody.status) setAccountStatus(quotaBody.status);
        setUpgradeBlockMessage(
          quotaBody.error ??
            'Você pode adicionar até 10 itens no plano gratuito e fazer até 2 comparações por mês.'
        );
        setUpgradeModalMode(quotaBody.status?.trialUsed ? 'plans' : 'trial');
        setUpgradeModalOpen(true);
        setOfflineDemo(false);
        return;
      }

      if (streamRes.ok && streamRes.body) {
        const reader = streamRes.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            let eventName = 'message';
            let dataStr = '';
            for (const line of frame.split(/\r?\n/)) {
              if (line.startsWith('event:')) eventName = line.slice(6).trim();
              else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
            }
            if (!dataStr) continue;

            if (eventName === 'progress') {
              const ev = JSON.parse(dataStr) as {
                percent: number;
                storeId: string;
                storeName: string;
                storeDone: number;
                storeTotal: number;
                phase: 'searching' | 'simulating' | 'done';
                currentItem?: string;
              };
              setProgress((prev) => {
                const nextStores = { ...(prev?.storeProgress ?? {}) };
                nextStores[ev.storeId] = {
                  name: ev.storeName,
                  done: ev.storeDone,
                  total: ev.storeTotal,
                };
                const msg =
                  ev.phase === 'simulating'
                    ? `Validando estoque e preços reais no CEP (${ev.storeName})...`
                    : ev.phase === 'done'
                      ? `${ev.storeName} concluído (${ev.storeDone}/${ev.storeTotal})`
                      : `Buscando "${ev.currentItem ?? ''}" em ${ev.storeName}...`;
                return {
                  percent: Math.max(prev?.percent ?? 0, ev.percent),
                  lineCount: ev.storeTotal || prev?.lineCount || lineCount,
                  message: msg,
                  storeProgress: nextStores,
                };
              });
            } else if (eventName === 'result') {
              streamedResult = JSON.parse(dataStr) as ComparisonPayload;
            } else if (eventName === 'error') {
              const errPayload = JSON.parse(dataStr) as { error?: string };
              throw new Error(errPayload.error ?? 'Erro ao comparar lista');
            }
          }
        }
      }

      if (!streamedResult) {
        const res = await fetch(`${apiBase}/v1/match`, {
          method: 'POST',
          headers: buildAuthHeaders(),
          body: JSON.stringify({
            cep: cleanCep,
            rawText: effectiveText,
            bypassCache,
            userId: clientId,
          }),
        });
        if (res.status === 402) {
          const quotaBody = (await res.json().catch(() => ({}))) as {
            error?: string;
            status?: AccountStatus;
          };
          if (quotaBody.status) setAccountStatus(quotaBody.status);
          setUpgradeBlockMessage(
            quotaBody.error ??
              'Você pode adicionar até 10 itens no plano gratuito e fazer até 2 comparações por mês.'
          );
          setUpgradeModalMode(quotaBody.status?.trialUsed ? 'plans' : 'trial');
          setUpgradeModalOpen(true);
          setOfflineDemo(false);
          return;
        }
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error ?? 'Erro ao comparar lista');
        }
        streamedResult = (await res.json()) as ComparisonPayload;
      }

      setResult(streamedResult);
      setSelectedStoreId(streamedResult.stores[0]?.storeId ?? null);
      if (streamedResult.accountStatus) {
        setAccountStatus(streamedResult.accountStatus);
      }
      setOfflineDemo(false);
      setBrandSearchItemId(null);
      setBrandSearchResults(null);
      recordHistoryAndSavings(streamedResult, cleanCep, effectiveText);
      trackCompare({
        itemCount: streamedResult.stores[0]?.totalItems ?? countInputItems(effectiveText),
        savingsCents: streamedResult.savingsCents,
        cheapestStore: streamedResult.stores[0]?.storeName ?? 'Mercado',
      });
    } catch {
      const demo = buildDemoComparison(cleanCep, effectiveText);
      setResult(demo);
      setSelectedStoreId(demo.stores[0]?.storeId ?? null);
      setOfflineDemo(true);
    } finally {
      setLoading(false);
      setProgress(null);
    }
  }

  async function handleSearchBrand(storeId: StoreId, itemId: string) {
    const q = brandSearchQuery.trim();
    if (q.length < 2) {
      setBrandSearchError('Digite pelo menos 2 caracteres da marca.');
      return;
    }
    setBrandSearchLoading(true);
    setBrandSearchError(null);
    try {
      const res = await fetch(`${apiBase}/v1/match/search-brand`, {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          comparisonId: result.comparisonId,
          storeId,
          itemId,
          query: q,
        }),
      });
      const data = (await res.json()) as {
        candidates?: Candidate[];
        comparison?: ComparisonPayload;
        error?: string;
      };
      if (!res.ok || !data.comparison) {
        setBrandSearchError(data.error ?? 'Não encontramos essa marca neste mercado.');
        return;
      }
      setResult(data.comparison);
      setBrandSearchResults(data.candidates ?? []);
      if ((data.candidates ?? []).length === 0) {
        setBrandSearchError('Nenhum produto disponível encontrado com essa busca no mercado.');
      }
    } catch {
      setBrandSearchError('Erro ao consultar a loja para essa marca.');
    } finally {
      setBrandSearchLoading(false);
    }
  }

  async function handleReportFeedback(storeId: StoreId, row: MatchedRow) {
    const key = `${storeId}:${row.item.id}`;
    setReportedKeys((prev) => ({ ...prev, [key]: true }));
    if (offlineDemo || !row.selected) return;
    await fetch(`${apiBase}/v1/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rawText: row.item.rawText,
        storeId,
        wrongSku: row.selected.skuId,
      }),
    }).catch(() => undefined);
  }

  async function handleSwapBrand(storeId: StoreId, itemId: string, newSkuId: string) {
    if (!offlineDemo && result.comparisonId !== 'demo-local') {
      try {
        const res = await fetch(`${apiBase}/v1/match/swap-brand`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            comparisonId: result.comparisonId,
            storeId,
            itemId,
            skuId: newSkuId,
          }),
        });
        if (res.ok) {
          setResult((await res.json()) as ComparisonPayload);
          return;
        }
      } catch {
        // fallback local
      }
    }

    const updatedStores = result.stores
      .map((store) => {
        if (store.storeId !== storeId) return store;
        const matched = store.matched.map((row) => {
          if (row.item.id !== itemId) return row;
          const all = [row.selected, ...row.alternatives].filter((c): c is Candidate => Boolean(c));
          const next = all.find((c) => c.skuId === newSkuId);
          if (!next) return row;
          return {
            ...row,
            selected: next,
            alternatives: all.filter((c) => c.skuId !== next.skuId),
            lineTotalCents: next.effectivePriceCents * row.item.quantity,
          };
        });
        const totalCents = matched.reduce((sum, r) => sum + r.lineTotalCents, 0);
        return { ...store, matched, totalCents };
      })
      .sort((a, b) => {
        if (b.matchedCount !== a.matchedCount) return b.matchedCount - a.matchedCount;
        return a.totalCents - b.totalCents;
      });

    const best = updatedStores[0];
    const last = updatedStores[updatedStores.length - 1];
    const savingsCents = best && last ? Math.max(0, last.totalCents - best.totalCents) : 0;
    const savingsPercent =
      last && last.totalCents > 0 ? Math.round((savingsCents / last.totalCents) * 100) : 0;

    setResult({
      ...result,
      stores: updatedStores,
      cheapestStoreId: best?.storeId ?? null,
      savingsCents,
      comparedAgainstStoreName: last?.storeName ?? null,
      savingsPercent,
    });
  }

  async function handleUpdateQuantity(itemId: string, rawNextQty: number, rowIndex: number) {
    const nextQty = Math.max(1, Math.min(50, Math.round(rawNextQty)));
    const seq = (qtyReqSeqRef.current[itemId] ?? 0) + 1;
    qtyReqSeqRef.current[itemId] = seq;

    setRawText((prev) => syncRawTextLineQuantity(prev, rowIndex, nextQty));

    setResult((prev) => {
      const updatedStores = prev.stores
        .map((store) => {
          const matched = store.matched.map((row) => {
            if (row.item.id !== itemId) return row;
            return {
              ...row,
              item: { ...row.item, quantity: nextQty },
              cartQuantity: nextQty,
              lineTotalCents: row.selected ? row.selected.effectivePriceCents * nextQty : 0,
            };
          });
          const totalCents = matched.reduce((sum, r) => sum + r.lineTotalCents, 0);
          const belowMinOrder =
            store.minOrderCents > 0 && totalCents > 0 && totalCents < store.minOrderCents;
          return {
            ...store,
            matched,
            totalCents,
            estimatedFullCents: totalCents + (store.missingEstimatedCents ?? 0),
            belowMinOrder,
          };
        })
        .sort((a, b) => {
          if (a.estimatedFullCents !== b.estimatedFullCents) {
            return a.estimatedFullCents - b.estimatedFullCents;
          }
          return a.totalCents - b.totalCents;
        });

      const best = updatedStores[0];
      const last = updatedStores[updatedStores.length - 1];
      const savingsCents = best && last ? Math.max(0, last.totalCents - best.totalCents) : 0;
      const savingsPercent =
        last && last.totalCents > 0 ? Math.round((savingsCents / last.totalCents) * 100) : 0;

      return {
        ...prev,
        stores: updatedStores,
        cheapestStoreId: best?.storeId ?? null,
        savingsCents,
        comparedAgainstStoreName: last?.storeName ?? null,
        savingsPercent,
      };
    });

    if (!offlineDemo && result.comparisonId !== 'demo-local') {
      try {
        const res = await fetch(`${apiBase}/v1/match/update-quantity`, {
          method: 'POST',
          headers: buildAuthHeaders(),
          body: JSON.stringify({
            comparisonId: result.comparisonId,
            itemId,
            quantity: nextQty,
          }),
        });
        if (res.ok && qtyReqSeqRef.current[itemId] === seq) {
          setResult((await res.json()) as ComparisonPayload);
        }
      } catch {
        // mantém recálculo otimista local
      }
    }
  }

  async function handleRemoveItem(itemId: string, rowIndex: number) {
    setRawText((prev) => removeRawTextLine(prev, rowIndex));

    const targetName = itemRows.find((r) => r.item.id === itemId)?.item.rawText?.toLowerCase() ?? '';
    if (targetName) {
      setBasket((prev) => {
        const next = { ...prev };
        for (const seed of FALLBACK_SHOWCASE_ITEMS) {
          if (targetName.includes(seed.listLine.replace(/^\d+\s+/, '').toLowerCase())) {
            delete next[seed.id];
          }
        }
        return next;
      });
    }

    setResult((prev) => {
      const updatedStores = prev.stores
        .map((store) => {
          const matched = store.matched.filter((row) => row.item.id !== itemId);
          const totalItems = Math.max(0, store.totalItems - 1);
          const matchedCount = matched.filter((r) => r.selected !== null).length;
          const totalCents = matched.reduce((sum, r) => sum + r.lineTotalCents, 0);
          const belowMinOrder =
            store.minOrderCents > 0 && totalCents > 0 && totalCents < store.minOrderCents;
          return {
            ...store,
            matched,
            matchedCount,
            totalItems,
            totalCents,
            estimatedFullCents: totalCents + (store.missingEstimatedCents ?? 0),
            belowMinOrder,
          };
        })
        .sort((a, b) => {
          if (a.estimatedFullCents !== b.estimatedFullCents) {
            return a.estimatedFullCents - b.estimatedFullCents;
          }
          return a.totalCents - b.totalCents;
        });

      const best = updatedStores[0];
      const last = updatedStores[updatedStores.length - 1];
      const savingsCents = best && last ? Math.max(0, last.totalCents - best.totalCents) : 0;
      const savingsPercent =
        last && last.totalCents > 0 ? Math.round((savingsCents / last.totalCents) * 100) : 0;

      return {
        ...prev,
        stores: updatedStores,
        cheapestStoreId: best?.storeId ?? null,
        savingsCents,
        comparedAgainstStoreName: last?.storeName ?? null,
        savingsPercent,
      };
    });

    if (!offlineDemo && result.comparisonId !== 'demo-local') {
      try {
        const res = await fetch(`${apiBase}/v1/match/remove-item`, {
          method: 'POST',
          headers: buildAuthHeaders(),
          body: JSON.stringify({
            comparisonId: result.comparisonId,
            itemId,
          }),
        });
        if (res.ok) {
          setResult((await res.json()) as ComparisonPayload);
        }
      } catch {
        // mantém remoção otimista local
      }
    }
  }

  const bestStore = result.stores[0];
  const activeStore =
    result.stores.find((s) => s.storeId === selectedStoreId) ?? bestStore;
  const activeRank = activeStore
    ? result.stores.findIndex((s) => s.storeId === activeStore.storeId) + 1
    : 1;
  const itemRows = bestStore?.matched ?? [];
  const savingsStore =
    result.stores.find((s) => s.storeId === result.cheapestStoreId) ?? bestStore;
  const savingsPercent = result.savingsPercent ?? 0;

  return (
    <div className={`min-h-screen transition-colors duration-200 ${theme.pageBg}`}>
      {/* Header */}
      <header className={`border-b ${theme.border} ${theme.headerBg}`}>
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={themeId === 'noturno' ? '/logo-mark-dark.png' : '/logo-mark.png'}
              alt="Cesta Voa"
              width={44}
              height={44}
              className="w-11 h-11 object-contain shrink-0"
            />
            <div>
              <div className={`font-extrabold text-lg leading-tight ${theme.brandTitle}`}>
                cestavoa
              </div>
              <div className={`text-xs ${theme.textMuted}`}>
                Belo Horizonte • Atacadão, Apoio Entrega &amp; Super Nosso
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Seletor com 3 designs direto na tela */}
            <div
              className={`inline-flex items-center gap-1 rounded-xl border p-1 ${theme.border}`}
              role="group"
              aria-label="Escolha o estilo visual"
            >
              {(Object.keys(THEMES) as ThemeId[]).map((id) => {
                const active = themeId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => selectTheme(id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                      active ? theme.winnerButton : theme.textMuted
                    }`}
                  >
                    {THEMES[id].label}
                  </button>
                );
              })}
            </div>

            {offlineDemo && (
              <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-[#FEF3C7] text-[#92400E]">
                Modo demonstração
              </span>
            )}

            {accountStatus.authenticated && accountStatus.email ? (
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs ${theme.border} ${theme.textSecondary}`}>
                {accountStatus.plan === 'trial' && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#DCFCE7] text-[#166534]">
                    7d grátis
                  </span>
                )}
                {accountStatus.plan === 'pro' && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#DCFCE7] text-[#166534]">
                    Pro
                  </span>
                )}
                <span className="max-w-[140px] truncate">{accountStatus.email}</span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="underline font-semibold cursor-pointer"
                >
                  Sair
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setUpgradeBlockMessage(null);
                  setUpgradeModalMode('login');
                  setUpgradeModalOpen(true);
                }}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${theme.presetBtn}`}
              >
                Entrar
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-4 sm:py-5 space-y-5">
        {!accountStatus.authenticated && loggedOutBannerVisible && (
          <div
            className={`rounded-2xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${theme.border} ${theme.cardBg}`}
          >
            <div className={theme.textSecondary}>
              Você saiu da conta{lastLoggedOutEmail ? ` (${lastLoggedOutEmail})` : ''}. Quer voltar
              com seu histórico salvo?
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setUpgradeBlockMessage(null);
                  setUpgradeModalMode('login');
                  setUpgradeModalOpen(true);
                }}
                className={`px-3 py-1 rounded-lg font-bold transition cursor-pointer ${theme.winnerButton}`}
              >
                Entrar novamente →
              </button>
              <button
                type="button"
                onClick={() => setLoggedOutBannerVisible(false)}
                className={`px-2.5 py-1 rounded-lg border font-semibold transition cursor-pointer ${theme.presetBtn}`}
              >
                Fechar
              </button>
            </div>
          </div>
        )}

        {/* Hero persuasivo + Campo de Lista no topo + Sugestões de Listas Prontas */}
        <section className={`rounded-2xl border p-4 sm:p-6 space-y-4 ${theme.border} ${theme.cardBg}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5 max-w-3xl">
              <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold ${theme.heroPill}`}>
                Grátis para começar em BH • Atacadão, Apoio Entrega e Super Nosso
              </span>
              <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                Compare sua lista nos 3 mercados de BH em segundos e abra o carrinho já montado.
              </h1>
              <p className={`text-xs sm:text-sm leading-relaxed ${theme.textSecondary}`}>
                Cole sua lista do WhatsApp ou ChatGPT, clique em uma lista pronta abaixo ou escolha pelos produtos com foto — economize tempo e dinheiro para receber tudo em casa.
              </p>
            </div>
            {totalAccumulatedSavedCents > 0 && (
              <span className={`px-3 py-1.5 rounded-full text-xs font-bold shrink-0 ${theme.heroPill}`}>
                Você já economizou {brl(totalAccumulatedSavedCents)}
              </span>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-end gap-2.5">
              <div className="w-36 shrink-0">
                <label
                  htmlFor="hero-cep-input"
                  className={`block text-[11px] font-bold uppercase tracking-wide mb-1 ${theme.textMuted}`}
                >
                  Seu CEP em BH
                </label>
                <input
                  id="hero-cep-input"
                  type="text"
                  value={cep}
                  onChange={(e) => setCep(e.target.value)}
                  placeholder="30130-010"
                  className={`w-full rounded-xl border px-3 py-2 text-sm font-semibold ${theme.inputBg}`}
                />
              </div>

              <div className="flex-1 min-w-[200px] flex flex-wrap items-center justify-between gap-2 pb-1">
                <span className={`text-xs ${theme.textMuted}`}>
                  {liveItemCount}{' '}
                  {liveItemCount === 1 ? 'item na lista' : 'itens na lista'} • pronto para comparar grátis
                </span>
                <div className="flex items-center gap-2">
                  {history.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setCep(history[0].cep);
                        setRawText(history[0].rawText);
                        setActiveView('comparador');
                      }}
                      className={`text-xs underline font-semibold cursor-pointer ${theme.textSecondary}`}
                    >
                      Recarregar última lista ({history[0].itemCount})
                    </button>
                  )}
                  {rawText.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRawText('')}
                      className={`text-xs underline cursor-pointer ${theme.textMuted}`}
                    >
                      Limpar
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
              <div className="lg:col-span-8">
                <label htmlFor="hero-list-textarea" className="sr-only">
                  Cole ou digite sua lista de compras
                </label>
                <textarea
                  id="hero-list-textarea"
                  rows={4}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder={'Cole sua lista aqui (1 item por linha):\n5 caixas de leite integral\n1 arroz branco 5kg\n1kg banana prata\n500g carne moída patinho'}
                  className={`w-full h-full min-h-[108px] rounded-xl border p-3 text-sm leading-relaxed ${theme.inputBg}`}
                />
              </div>
              <div className="lg:col-span-4 flex flex-col justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveView('comparador');
                    void handleCompare(false);
                    scrollToResults();
                  }}
                  disabled={loading}
                  className={`w-full flex-1 min-h-[54px] px-4 py-3 rounded-xl text-sm font-extrabold transition disabled:opacity-60 cursor-pointer ${theme.ctaPrimary}`}
                >
                  {loading ? 'Comparando nos 3 mercados...' : 'Comparar grátis nos 3 mercados →'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('vitrine')}
                  className={`w-full px-3 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${theme.presetBtn}`}
                >
                  Ou montar clicando nas fotos →
                </button>
              </div>
            </div>

            {!accountStatus.hasFullAccess && liveItemCount > accountStatus.freeMaxItems && (
              <div className="rounded-xl border border-[#15803D]/40 bg-[#ECFDF5] text-[#14532D] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5 max-w-2xl">
                  <div className="font-extrabold text-sm">
                    {accountStatus.trialUsed
                      ? `Sua lista tem ${liveItemCount} itens`
                      : `Sua lista tem ${liveItemCount} itens — libere 7 dias grátis com todos os recursos!`}
                  </div>
                  <p className="leading-relaxed">
                    {accountStatus.trialUsed
                      ? 'Para comparar listas acima de 10 itens, escolha liberar sua conta.'
                      : 'No modo sem cadastro você compara até 10 itens grátis. Cadastre seu e-mail agora e desbloqueie listas ilimitadas, divisão em 2 mercados e as 56 receitas bônus.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUpgradeBlockMessage(
                      accountStatus.trialUsed
                        ? `Sua lista tem ${liveItemCount} itens. Libere acesso completo para comparar tudo de uma vez.`
                        : `Sua lista tem ${liveItemCount} itens! Cadastre seu e-mail grátis para liberar 7 dias com todos os recursos.`
                    );
                    setUpgradeModalMode(accountStatus.trialUsed ? 'plans' : 'trial');
                    setUpgradeModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold bg-[#15803D] hover:bg-[#166534] text-white shrink-0 cursor-pointer transition"
                >
                  {accountStatus.trialUsed
                    ? 'Liberar lista completa →'
                    : 'Cadastrar e liberar 7 dias grátis →'}
                </button>
              </div>
            )}

            {errorMsg && <p className="text-xs font-medium text-[#DC2626]">{errorMsg}</p>}
          </div>

          {/* Listas Prontas em destaque */}
          <div className={`pt-3 border-t space-y-2 ${theme.border}`}>
            <div className={`text-xs font-bold ${theme.textSecondary}`}>
              Ou clique em uma lista pronta (depois é só ajustar marcas, quantidades ou adicionar novos itens):
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {WEEKLY_PRESETS.map((preset) => {
                const count = preset.text.split(/\r?\n/).filter((l) => l.trim().length >= 2).length;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectWeeklyPreset(preset.text, true)}
                    title={preset.subtitle}
                    className={`rounded-xl border p-2.5 text-left transition cursor-pointer hover:opacity-95 ${theme.presetBtn}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold uppercase opacity-75">{preset.badge}</span>
                      <span className={`text-[10px] tabular-nums ${theme.textMuted}`}>{count} itens</span>
                    </div>
                    <div className="text-xs font-extrabold leading-snug mt-0.5">{preset.label}</div>
                    <div className={`text-[11px] leading-tight mt-0.5 line-clamp-2 ${theme.textMuted}`}>
                      {preset.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Layout principal com Menu Lateral Esquerdo + Área de Conteúdo */}
        <div ref={resultsRef} className="flex flex-col lg:flex-row gap-5 items-start scroll-mt-4">
          {/* Menu Lateral Esquerdo */}
          <aside className="w-full lg:w-64 lg:sticky lg:top-4 shrink-0 space-y-3">
            <div className={`rounded-2xl border p-3.5 space-y-1.5 ${theme.border} ${theme.cardBg}`}>
              <div className="space-y-1.5" role="tablist" aria-label="Modos de compra Cesta Voa">
                <div className={`text-[11px] font-bold uppercase tracking-wide ${theme.textMuted}`}>
                  Navegação
                </div>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === 'vitrine'}
                  onClick={() => setActiveView('vitrine')}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer flex items-center justify-between ${
                    activeView === 'vitrine' ? `${theme.winnerButton} border-transparent` : theme.presetBtn
                  }`}
                >
                  <span>1. Montar Lista com Fotos</span>
                  {Object.keys(basket).length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-white/25">
                      {Object.keys(basket).length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === 'comparador'}
                  onClick={() => setActiveView('comparador')}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                    activeView === 'comparador' ? `${theme.winnerButton} border-transparent` : theme.presetBtn
                  }`}
                >
                  2. Comparar &amp; Ir p/ Carrinho
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === 'receitas'}
                  onClick={() => setActiveView('receitas')}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                    activeView === 'receitas' ? `${theme.winnerButton} border-transparent` : theme.presetBtn
                  }`}
                >
                  3. Receitas Bônus (56)
                </button>
              </div>
            </div>

            {/* Categorias na lateral esquerda */}
            <div className={`rounded-2xl border p-3.5 space-y-2 ${theme.border} ${theme.cardBg}`}>
              <div className={`text-[11px] font-bold uppercase tracking-wide ${theme.textMuted}`}>
                Categorias do Mercado
              </div>
              <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
                {SHOWCASE_CATEGORIES.map((cat) => {
                  const isActive = activeView === 'vitrine' && activeCategory === cat;
                  const count =
                    cat === 'Todos'
                      ? FALLBACK_SHOWCASE_ITEMS.length
                      : FALLBACK_SHOWCASE_ITEMS.filter((i) => i.category === cat).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setActiveCategory(cat);
                        setActiveView('vitrine');
                      }}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center justify-between gap-2 shrink-0 lg:w-full text-left ${
                        isActive ? theme.winnerButton : `hover:bg-black/5 ${theme.textSecondary}`
                      }`}
                    >
                      <span className="truncate">{cat}</span>
                      <span className={`text-[11px] tabular-nums ${isActive ? 'opacity-90' : theme.textMuted}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Área Principal Direita */}
          <div className="flex-1 min-w-0 w-full space-y-5">
            {activeView === 'vitrine' && (
              <ShowcaseCatalog
                apiBase={apiBase}
                cep={cep}
                theme={theme}
                activeCategory={activeCategory}
                basket={basket}
                onChangeQty={handleShowcaseQtyChange}
                onCompareBasket={handleCompareBasket}
                onSwitchToList={() => setActiveView('comparador')}
              />
            )}

            {activeView === 'receitas' && (
              <RecipesBonusSection
                theme={theme}
                hasFullAccess={accountStatus.hasFullAccess}
                onUseRecipeList={handleUseRecipeList}
                onRequireUpgrade={(msg) => {
                  setUpgradeBlockMessage(msg);
                  setUpgradeModalMode(accountStatus.trialUsed ? 'plans' : 'trial');
                  setUpgradeModalOpen(true);
                }}
              />
            )}

            {/* Comparador: Barra rápida para adicionar item + Resultados ocupando 100% da largura */}
            {activeView === 'comparador' && (
            <section className="space-y-4">
              <div className={`border rounded-2xl p-4 space-y-3 ${theme.border} ${theme.cardBg}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
                      Comparação nos 3 mercados de BH
                    </h2>
                    <p className={`text-xs ${theme.textMuted}`}>
                      Ajuste marcas e quantidades direto abaixo ou adicione um novo item na hora.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView('vitrine')}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${theme.presetBtn}`}
                  >
                    + Escolher mais com foto
                  </button>
                </div>

                <form onSubmit={handleQuickAddItem} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={quickAddText}
                    onChange={(e) => setQuickAddText(e.target.value)}
                    placeholder="+ Adicionar novo item rápido (ex: 1kg banana prata, 1 café 500g...)"
                    className={`flex-1 rounded-xl border px-3 py-2 text-xs sm:text-sm ${theme.inputBg}`}
                  />
                  <button
                    type="submit"
                    disabled={loading || quickAddText.trim().length < 2}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition disabled:opacity-50 cursor-pointer shrink-0 ${theme.winnerButton}`}
                  >
                    Adicionar e comparar
                  </button>
                </form>
              </div>

              <div className="space-y-4">
            {loading && progress && (
              <div
                aria-live="polite"
                className={`rounded-2xl border p-4 space-y-3 ${theme.border} ${theme.cardBg}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`inline-block w-4 h-4 rounded-full border-2 border-t-transparent animate-spin ${theme.winnerAccent}`}
                      style={{ borderColor: 'currentColor', borderTopColor: 'transparent' }}
                    />
                    <span className="text-sm font-bold">
                      Comparando {progress.lineCount} itens nos 3 mercados... ({progress.percent}%)
                    </span>
                  </div>
                  <span className={`text-xs font-mono tabular-nums px-2 py-0.5 rounded-md ${theme.tableHeadBg}`}>
                    {elapsedSec.toFixed(1)}s
                  </span>
                </div>

                <div className="w-full h-2.5 rounded-full overflow-hidden bg-black/10">
                  <div
                    className="h-full rounded-full transition-all duration-150 bg-[#15803D]"
                    style={{ width: `${Math.max(4, progress.percent)}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {Object.entries(progress.storeProgress).map(([id, st]) => (
                    <span
                      key={id}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium tabular-nums ${theme.tableHeadBg}`}
                    >
                      {st.name} <strong>{st.done}/{st.total}</strong>
                    </span>
                  ))}
                </div>

                <div className={`text-xs ${theme.textMuted}`}>{progress.message}</div>
              </div>
            )}

            {activeStore && (
              <div
                className={`rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 ${theme.winnerCard}`}
              >
                <div>
                  <div className={`text-xs font-bold uppercase tracking-wide ${theme.winnerAccent}`}>
                    {activeRank === 1
                      ? `Mais barato agora • ${activeStore.matchedCount}/${activeStore.totalItems} itens`
                      : `Mercado selecionado (${activeRank}º lugar) • ${activeStore.matchedCount}/${activeStore.totalItems} itens`}
                  </div>
                  <div className={`text-xl font-extrabold mt-0.5 tabular-nums ${theme.winnerTitle}`}>
                    {activeStore.storeName}:{' '}
                    {brl(
                      activeStore.totalCents +
                        (includeShipping ? activeStore.estimatedShippingCents : 0)
                    )}
                  </div>
                  <div className={`text-xs mt-0.5 ${theme.winnerSub}`}>
                    {activeStore.missingEstimatedCents > 0 && (
                      <span className="block">
                        Total real estimado (com {activeStore.totalItems - activeStore.matchedCount} faltantes):{' '}
                        <strong>
                          {brl(
                            activeStore.estimatedFullCents +
                              (includeShipping ? activeStore.estimatedShippingCents : 0)
                          )}
                        </strong>
                      </span>
                    )}
                    {result.savingsCents > 0 ? (
                      <>
                        Economia real de <strong>{brl(result.savingsCents)}</strong>
                        {savingsPercent > 0 ? ` (-${savingsPercent}%)` : ''}
                        {result.commonItemsCount
                          ? ` nos ${result.commonItemsCount} itens comparáveis`
                          : ' na cesta comparada'}
                      </>
                    ) : (
                      'Melhor cobertura encontrada para o seu CEP'
                    )}
                  </div>
                </div>
                {activeStore.matchedCount > 0 ? (
                  <a
                    href={activeStore.shortCartUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() =>
                      trackCartOutbound({
                        storeName: activeStore.storeName,
                        totalCents: activeStore.totalCents,
                        itemCount: activeStore.matchedCount,
                      })
                    }
                    className={`px-4 py-2.5 rounded-xl text-xs font-bold transition ${theme.winnerButton}`}
                  >
                    Abrir carrinho no {activeStore.storeName} →
                  </a>
                ) : (
                  <span className="px-4 py-2.5 rounded-xl text-xs font-semibold opacity-60 border border-current">
                    Sem itens disponíveis
                  </span>
                )}
              </div>
            )}

            {/* Toggle frete estimado + resumo de frescor */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className={`inline-flex items-center gap-2 cursor-pointer select-none ${theme.textSecondary}`}>
                <input
                  type="checkbox"
                  checked={includeShipping}
                  onChange={(e) => setIncludeShipping(e.target.checked)}
                  className="rounded accent-[#15803D]"
                />
                <span>Incluir frete estimado na comparação</span>
              </label>
              <div className="flex items-center gap-2">
                <span className={theme.textMuted}>{freshnessLabel}</span>
                <button
                  type="button"
                  onClick={() => handleCompare(true)}
                  disabled={loading}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition disabled:opacity-50 ${theme.presetBtn}`}
                >
                  Atualizar preços
                </button>
              </div>
            </div>

            {/* Store Ranking Cards (todos clicáveis) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {result.stores.map((store, idx) => {
                const isSelected = store.storeId === activeStore?.storeId;
                const missingCount = store.totalItems - store.matchedCount;
                const shownSubtotal =
                  store.totalCents + (includeShipping ? store.estimatedShippingCents : 0);
                const shownFull =
                  store.estimatedFullCents + (includeShipping ? store.estimatedShippingCents : 0);
                return (
                  <div
                    key={store.storeId}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedStoreId(store.storeId)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedStoreId(store.storeId);
                      }
                    }}
                    className={`rounded-2xl p-3.5 border cursor-pointer transition hover:opacity-95 flex flex-col justify-between gap-2 ${
                      isSelected ? theme.storeFirstCard : theme.storeCard
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1 text-xs">
                        <span className={`font-bold ${idx === 0 || isSelected ? theme.winnerAccent : theme.textMuted}`}>
                          {idx + 1}º lugar
                        </span>
                        <div className="flex items-center gap-1">
                          {isSelected && (
                            <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${theme.winnerButton}`}>
                              Selecionado
                            </span>
                          )}
                          <span className={`px-2 py-0.5 rounded-full text-xs ${theme.tableHeadBg}`}>
                            {store.matchedCount}/{store.totalItems}
                          </span>
                        </div>
                      </div>
                      <div className="font-bold text-sm mt-1">{store.storeName}</div>
                      <div className={`text-xs ${theme.textMuted}`}>{store.group}</div>
                      <div className="text-lg font-extrabold mt-2 tabular-nums">
                        {brl(shownSubtotal)}
                      </div>
                      {includeShipping && store.estimatedShippingCents > 0 && (
                        <div className={`text-xs ${theme.textMuted}`}>
                          (inclui frete est. {brl(store.estimatedShippingCents)})
                        </div>
                      )}
                      {store.matchedCount > 0 && missingCount > 0 && (
                        <div className={`text-xs mt-1 space-y-0.5 ${theme.textMuted}`}>
                          <div>
                            Falta {missingCount} {missingCount === 1 ? 'item' : 'itens'}
                            {store.missingEstimatedCents > 0
                              ? ` (~${brl(store.missingEstimatedCents)}${
                                  store.missingFallbackStoreName
                                    ? ` no ${store.missingFallbackStoreName}`
                                    : ''
                                })`
                              : ''}
                          </div>
                          {store.missingEstimatedCents > 0 && (
                            <div className={`font-semibold ${theme.textSecondary}`}>
                              Total real ~{brl(shownFull)}
                            </div>
                          )}
                        </div>
                      )}
                      {store.belowMinOrder && (
                        <div className="mt-1.5 inline-block px-2 py-0.5 rounded-md text-xs font-medium bg-[#FEF3C7] text-[#92400E]">
                          Abaixo do mín. ({brl(store.minOrderCents)})
                        </div>
                      )}
                    </div>

                    <div className="pt-1">
                      {store.matchedCount > 0 ? (
                        <a
                          href={store.shortCartUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => {
                            e.stopPropagation();
                            trackCartOutbound({
                              storeName: store.storeName,
                              totalCents: store.totalCents,
                              itemCount: store.matchedCount,
                            });
                          }}
                          className={`inline-flex items-center justify-center w-full px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                            isSelected ? theme.winnerButton : theme.presetBtn + ' border'
                          }`}
                        >
                          Abrir carrinho ({store.matchedCount}/{store.totalItems}) →
                        </a>
                      ) : (
                        <span className={`block text-xs ${theme.textMuted}`}>
                          Nenhum item encontrado
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Matrix + Brand Swap */}
            <div className={`rounded-2xl border overflow-hidden ${theme.border} ${theme.cardBg}`}>
              <div
                className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 text-xs font-semibold ${theme.border} ${theme.textSecondary}`}
              >
                <span>
                  Itens e troca de marca{activeStore ? ` (${activeStore.storeName})` : ''}
                </span>
                <span className={theme.textMuted}>
                  {freshnessLabel} ({quotedTime})
                </span>
              </div>
              <div>
                <table className="w-full table-fixed text-left text-xs border-collapse">
                  <thead>
                    <tr className={`border-b ${theme.border} ${theme.tableHeadBg}`}>
                      <th className="py-2.5 px-3 sm:px-4 font-semibold w-auto">Item / Trocar marca</th>
                      {result.stores.map((s) => {
                        const isColSelected = s.storeId === activeStore?.storeId;
                        return (
                          <th key={s.storeId} className="py-2.5 px-1.5 sm:px-3 font-semibold text-right w-[68px] sm:w-[94px]">
                            <button
                              type="button"
                              onClick={() => setSelectedStoreId(s.storeId)}
                              className={`hover:underline cursor-pointer leading-tight ${
                                isColSelected ? `underline font-bold ${theme.winnerAccent}` : ''
                              }`}
                            >
                              {s.storeName}
                            </button>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${theme.divide}`}>
                    {itemRows.map((row, rowIndex) => {
                      const activeRow =
                        activeStore?.matched.find((m) => m.item.id === row.item.id) ?? row;
                      const sel = activeRow.selected;
                      const suggestions = activeRow.suggestions ?? [];
                      const feedbackKey = activeStore ? `${activeStore.storeId}:${row.item.id}` : '';
                      const isReported = Boolean(feedbackKey && reportedKeys[feedbackKey]);
                      const displayQty = activeRow.cartQuantity ?? row.item.quantity;
                      return (
                        <tr key={row.item.id}>
                          <td className="py-3 px-3 sm:px-4 min-w-0">
                            <div className="flex items-start gap-2.5">
                              {sel?.imageUrl && !failedRowImages[`${row.item.id}:${sel.skuId}`] ? (
                                <img
                                  src={sel.imageUrl}
                                  alt={sel.name}
                                  loading="lazy"
                                  onError={() =>
                                    setFailedRowImages((prev) => ({
                                      ...prev,
                                      [`${row.item.id}:${sel.skuId}`]: true,
                                    }))
                                  }
                                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl border border-[#E2E8F0] bg-white object-contain p-1 shrink-0"
                                />
                              ) : (
                                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl border border-[#E2E8F0] bg-white flex items-center justify-center text-lg shrink-0">
                                  🛒
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <QuantityControl
                                value={displayQty}
                                label={formatItemNameWithoutQty(row.item)}
                                borderClass={theme.border}
                                inputBgClass={theme.inputBg}
                                onChange={(nextQty) =>
                                  handleUpdateQuantity(row.item.id, nextQty, rowIndex)
                                }
                                onRemove={() => void handleRemoveItem(row.item.id, rowIndex)}
                              />
                              <button
                                type="button"
                                onClick={() => void handleRemoveItem(row.item.id, rowIndex)}
                                aria-label={`Excluir ${formatItemNameWithoutQty(row.item)}`}
                                title="Excluir item da lista"
                                className="p-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] hover:bg-[#FEE2E2] transition cursor-pointer"
                              >
                                <TrashSvg />
                              </button>
                              <span className={`font-semibold ${theme.textPrimary}`}>
                                {formatItemNameWithoutQty(row.item)}
                              </span>
                              {sel?.discountPercent && sel.discountPercent >= 5 && (
                                <span className="px-1.5 py-0.5 rounded text-xs font-bold bg-[#DCFCE7] text-[#166534]">
                                  -{sel.discountPercent}% OFF
                                </span>
                              )}
                            </div>

                            <div className={`text-xs mt-0.5 flex flex-wrap items-center gap-2 ${theme.textMuted}`}>
                              <span>
                                {sel ? sel.name : 'Não disponível neste mercado'}
                              </span>
                              {sel?.normalizedUnitPriceLabel && (
                                <span className="font-mono opacity-85">
                                  ({sel.normalizedUnitPriceLabel})
                                </span>
                              )}
                              {activeStore && sel && activeRow.alternatives.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setVisualBrandItemId(
                                      visualBrandItemId === row.item.id ? null : row.item.id
                                    )
                                  }
                                  className={`underline font-semibold cursor-pointer ${theme.winnerAccent}`}
                                >
                                  {visualBrandItemId === row.item.id
                                    ? 'Fechar fotos das marcas'
                                    : `Ver fotos (${activeRow.alternatives.length + 1} opções)`}
                                </button>
                              )}
                              {activeStore && sel && (
                                <button
                                  type="button"
                                  disabled={isReported}
                                  onClick={() => handleReportFeedback(activeStore.storeId, activeRow)}
                                  className="underline hover:opacity-100 opacity-75 disabled:no-underline cursor-pointer"
                                >
                                  {isReported ? 'Reportado ✓' : 'Item errado?'}
                                </button>
                              )}
                              {activeStore && !offlineDemo && result.comparisonId !== 'demo-local' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (brandSearchItemId === row.item.id) {
                                      setBrandSearchItemId(null);
                                      setBrandSearchResults(null);
                                      setBrandSearchError(null);
                                    } else {
                                      setBrandSearchItemId(row.item.id);
                                      setBrandSearchQuery('');
                                      setBrandSearchResults(null);
                                      setBrandSearchError(null);
                                    }
                                  }}
                                  className="underline hover:opacity-100 opacity-85 cursor-pointer"
                                >
                                  {brandSearchItemId === row.item.id ? 'Fechar busca' : 'Outra marca?'}
                                </button>
                              )}
                            </div>

                            {activeStore && visualBrandItemId === row.item.id && sel && (
                              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-w-[460px]">
                                {[sel, ...activeRow.alternatives].slice(0, 6).map((opt) => {
                                  const isPicked = opt.skuId === sel.skuId;
                                  return (
                                    <button
                                      key={opt.skuId}
                                      type="button"
                                      onClick={() => {
                                        void handleSwapBrand(
                                          activeStore.storeId,
                                          row.item.id,
                                          opt.skuId
                                        );
                                        setVisualBrandItemId(null);
                                      }}
                                      className={`flex items-center gap-2 rounded-xl border p-2 text-left transition cursor-pointer ${
                                        isPicked ? 'border-2 border-[#15803D] bg-[#F0FDF4]' : theme.presetBtn
                                      }`}
                                    >
                                      {opt.imageUrl ? (
                                        <img
                                          src={opt.imageUrl}
                                          alt={opt.name}
                                          loading="lazy"
                                          className="w-10 h-10 rounded-lg bg-white border border-[#E2E8F0] object-contain p-0.5 shrink-0"
                                        />
                                      ) : (
                                        <div className="w-10 h-10 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center text-sm shrink-0">
                                          🛒
                                        </div>
                                      )}
                                      <div className="min-w-0 flex-1">
                                        <div className="text-[11px] font-bold truncate">
                                          {opt.brand || opt.name}
                                        </div>
                                        <div className="text-[11px] opacity-80 truncate">{opt.name}</div>
                                        <div className={`text-xs font-extrabold ${theme.winnerAccent}`}>
                                          {brl(opt.effectivePriceCents)}
                                        </div>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {activeStore && brandSearchItemId === row.item.id && (
                              <div className="mt-1.5 p-2 rounded-xl border border-dashed space-y-1.5 max-w-[340px]">
                                <div className="flex gap-1.5">
                                  <input
                                    type="text"
                                    value={brandSearchQuery}
                                    onChange={(e) => setBrandSearchQuery(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleSearchBrand(activeStore.storeId, row.item.id);
                                      }
                                    }}
                                    placeholder="Ex.: 3 Corações, Pilão, Camil"
                                    className={`flex-1 rounded-lg border px-2 py-1 text-xs ${theme.inputBg}`}
                                  />
                                  <button
                                    type="button"
                                    disabled={brandSearchLoading}
                                    onClick={() => handleSearchBrand(activeStore.storeId, row.item.id)}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition disabled:opacity-50 ${theme.winnerButton}`}
                                  >
                                    {brandSearchLoading ? '...' : 'Buscar'}
                                  </button>
                                </div>
                                {brandSearchError && (
                                  <div className="text-xs text-[#DC2626]">{brandSearchError}</div>
                                )}
                                {brandSearchResults && brandSearchResults.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {brandSearchResults.map((cand) => (
                                      <button
                                        key={cand.skuId}
                                        type="button"
                                        onClick={async () => {
                                          await handleSwapBrand(
                                            activeStore.storeId,
                                            row.item.id,
                                            cand.skuId
                                          );
                                          setBrandSearchItemId(null);
                                          setBrandSearchResults(null);
                                        }}
                                        className={`px-2 py-1 rounded-lg border text-xs text-left transition ${theme.presetBtn}`}
                                      >
                                        {cand.brand ? `${cand.brand} · ` : ''}
                                        {cand.name} ({brl(cand.effectivePriceCents)})
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}

                            {activeStore && sel && activeRow.alternatives.length > 0 && (
                              <div className="mt-1">
                                <select
                                  aria-label={`Trocar marca para ${row.item.rawText}`}
                                  value={sel.skuId}
                                  onChange={(e) =>
                                    handleSwapBrand(
                                      activeStore.storeId,
                                      row.item.id,
                                      e.target.value
                                    )
                                  }
                                  className={`rounded-lg border px-2 py-1 text-xs w-full max-w-[340px] truncate ${theme.inputBg}`}
                                >
                                  {[sel, ...activeRow.alternatives]
                                    .filter((c): c is Candidate => Boolean(c))
                                    .map((opt) => (
                                      <option key={opt.skuId} value={opt.skuId}>
                                        {opt.brand ? `${opt.brand} · ` : ''}
                                        {opt.name} ({brl(opt.effectivePriceCents)})
                                      </option>
                                    ))}
                                </select>
                              </div>
                            )}

                            {activeStore && !sel && suggestions.length > 0 && (
                              <div className="mt-1">
                                <select
                                  aria-label={`Escolher parecido para ${row.item.rawText}`}
                                  defaultValue=""
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      handleSwapBrand(
                                        activeStore.storeId,
                                        row.item.id,
                                        e.target.value
                                      );
                                    }
                                  }}
                                  className={`rounded-lg border px-2 py-1 text-xs w-full max-w-[340px] truncate ${theme.inputBg}`}
                                >
                                  <option value="">Escolher parecido manualmente ({suggestions.length})...</option>
                                  {suggestions.map((opt) => (
                                    <option key={opt.skuId} value={opt.skuId}>
                                      {opt.brand ? `${opt.brand} · ` : ''}
                                      {opt.name} ({brl(opt.effectivePriceCents)})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                              </div>
                            </div>
                          </td>
                          {result.stores.map((s) => {
                            const storeRow = s.matched.find((m) => m.item.id === row.item.id);
                            const isColSelected = s.storeId === activeStore?.storeId;
                            return (
                              <td
                                key={s.storeId}
                                className={`py-3 px-1.5 sm:px-3 text-right tabular-nums whitespace-nowrap ${
                                  isColSelected ? 'font-bold' : ''
                                }`}
                              >
                                {storeRow?.selected ? brl(storeRow.lineTotalCents) : '—'}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Destaque de economia no final da lista */}
            {savingsStore && (
              <div className={`rounded-2xl p-4 sm:p-5 space-y-3 ${theme.savingsBanner}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className={`text-xs font-bold uppercase tracking-wide ${theme.winnerAccent}`}>
                      Economia só por comparar os preços
                    </div>
                    <div className={`text-xl sm:text-2xl font-extrabold mt-0.5 tabular-nums ${theme.savingsHeading}`}>
                      {result.savingsCents > 0 ? (
                        <>
                          Você economizou {brl(result.savingsCents)}
                          {savingsPercent > 0 ? ` (-${savingsPercent}%)` : ''} nesta compra!
                        </>
                      ) : (
                        'Comparação concluída entre os 3 mercados de BH'
                      )}
                    </div>
                    <p className={`text-xs mt-1 ${theme.savingsSub}`}>
                      {result.savingsCents > 0 && result.comparedAgainstStoreName ? (
                        <>
                          Comparando <strong>{savingsStore.storeName}</strong> com{' '}
                          <strong>{result.comparedAgainstStoreName}</strong>
                          {result.commonItemsCount
                            ? ` nos ${result.commonItemsCount} itens comparáveis.`
                            : ' na cesta completa.'}
                        </>
                      ) : (
                        'Troque marcas acima ou compare com mais mercados para ver a diferença na hora.'
                      )}
                    </p>
                  </div>

                  <a
                    href={savingsStore.shortCartUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() =>
                      trackCartOutbound({
                        storeName: savingsStore.storeName,
                        totalCents: savingsStore.totalCents,
                        itemCount: savingsStore.matchedCount,
                      })
                    }
                    className={`px-4 py-2.5 rounded-xl text-xs font-bold transition shrink-0 ${theme.winnerButton}`}
                  >
                    Ir para o carrinho mais barato →
                  </a>
                </div>

                {result.savingsCents > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className={`rounded-xl px-3.5 py-2.5 ${theme.savingsPill}`}>
                      <div className="text-xs opacity-80">Projeção no mês (4 compras)</div>
                      <div className="text-base font-extrabold tabular-nums">
                        {brl(result.savingsCents * 4)} economizados
                      </div>
                    </div>
                    <div className={`rounded-xl px-3.5 py-2.5 ${theme.savingsPill}`}>
                      <div className="text-xs opacity-80">Projeção no ano (compra semanal)</div>
                      <div className="text-base font-extrabold tabular-nums">
                        {brl(result.savingsCents * 52)} economizados
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Otimizador: Dividir compra em 2 mercados (Fase B) */}
            {result.splitRecommendation && (
              <div className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${theme.border} ${theme.cardBg}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${theme.heroPill}`}>
                        Otimizador Pro
                      </span>
                      <h2 className="text-base font-extrabold">
                        Dividir a compra em 2 mercados ({result.splitRecommendation.coveredCount}/
                        {result.splitRecommendation.totalItems} itens)
                      </h2>
                    </div>
                    <p className={`text-xs mt-1 ${theme.textSecondary}`}>
                      Produtos: <strong>{brl(result.splitRecommendation.itemsSubtotalCents)}</strong> •
                      Fretes est.: <strong>{brl(result.splitRecommendation.totalShippingCents)}</strong> •
                      Total combinado:{' '}
                      <strong>{brl(result.splitRecommendation.totalWithShippingCents)}</strong>
                    </p>
                  </div>

                  {result.splitRecommendation.netSavingsWithShippingCents > 0 ? (
                    <span className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#DCFCE7] text-[#166534]">
                      Economiza {brl(result.splitRecommendation.netSavingsWithShippingCents)} líquido (já com 2 fretes)
                    </span>
                  ) : (
                    <span className={`px-3 py-1.5 rounded-xl text-xs font-medium ${theme.tableHeadBg}`}>
                      Economia de {brl(result.splitRecommendation.savingsVsBestSingleCents)} nos itens (2 fretes reduzem ganho)
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {result.splitRecommendation.legs.map((leg) => (
                    <div
                      key={leg.storeId}
                      className={`rounded-xl border p-3 flex flex-col justify-between gap-2 ${theme.border}`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm">{leg.storeName}</span>
                          <span className={`px-2 py-0.5 rounded-full text-xs ${theme.tableHeadBg}`}>
                            {leg.itemCount} {leg.itemCount === 1 ? 'item' : 'itens'}
                          </span>
                        </div>
                        <div className="text-base font-extrabold mt-1 tabular-nums">
                          {brl(leg.subtotalCents)}{' '}
                          <span className={`text-xs font-normal ${theme.textMuted}`}>
                            + frete {brl(leg.estimatedShippingCents)}
                          </span>
                        </div>
                        {leg.belowMinOrder && (
                          <div className="mt-1 inline-block px-2 py-0.5 rounded text-xs bg-[#FEF3C7] text-[#92400E]">
                            Abaixo do mín. ({brl(leg.minOrderCents)})
                          </div>
                        )}
                      </div>
                      {accountStatus.hasFullAccess ? (
                        <a
                          href={leg.shortCartUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() =>
                            trackCartOutbound({
                              storeName: leg.storeName,
                              totalCents: leg.subtotalCents,
                              itemCount: leg.itemCount,
                            })
                          }
                          className={`inline-flex items-center justify-center w-full px-3 py-2 rounded-lg text-xs font-bold transition ${theme.winnerButton}`}
                        >
                          Abrir carrinho {leg.storeName} ({leg.itemCount}) →
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setUpgradeBlockMessage(
                              accountStatus.trialUsed
                                ? 'Desbloqueie a divisão automática em 2 mercados para economizar ainda mais.'
                                : 'Cadastre seu e-mail grátis e libere 7 dias com todos os recursos, incluindo a divisão automática em 2 mercados!'
                            );
                            setUpgradeModalMode(accountStatus.trialUsed ? 'plans' : 'trial');
                            setUpgradeModalOpen(true);
                          }}
                          className={`inline-flex items-center justify-center w-full px-3 py-2 rounded-lg border text-xs font-bold transition ${theme.presetBtn}`}
                        >
                          Desbloquear {leg.storeName} ({leg.itemCount} itens) 🔒
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {!accountStatus.hasFullAccess && (
                  <button
                    type="button"
                    onClick={() => {
                      setUpgradeBlockMessage(
                        accountStatus.trialUsed
                          ? 'Desbloqueie os 2 carrinhos divididos para economizar ainda mais na compra.'
                          : 'Cadastre seu e-mail grátis e libere 7 dias com todos os recursos, incluindo os 2 carrinhos divididos!'
                      );
                      setUpgradeModalMode(accountStatus.trialUsed ? 'plans' : 'trial');
                      setUpgradeModalOpen(true);
                    }}
                    className={`w-full py-2.5 rounded-xl text-xs font-bold transition ${theme.ctaPrimary}`}
                  >
                    {accountStatus.trialUsed
                      ? 'Desbloquear divisão em 2 mercados →'
                      : 'Desbloquear divisão em 2 mercados nos 7 dias grátis →'}
                  </button>
                )}
              </div>
            )}

            <p className={`text-xs ${theme.textMuted}`}>
              Preços consultados às {quotedTime}. Frete e pedido mínimo finais são confirmados diretamente no checkout do mercado escolhido.{' '}
              <a href="/privacidade" className="underline hover:opacity-100">
                Política de Privacidade e Termos (LGPD)
              </a>
            </p>
          </div>
        </section>
        )}
          </div>
        </div>

        <FeedbackSection
          theme={theme}
          tableHeadBg={theme.tableHeadBg}
          apiBase={apiBase}
          accountStatus={accountStatus}
          savedEmail={savedEmail}
          buildAuthHeaders={() => buildAuthHeaders()}
          onRequireLogin={() => {
            setUpgradeBlockMessage(null);
            setUpgradeModalMode('login');
            setUpgradeModalOpen(true);
          }}
        />
      </main>

      <UpgradeModal
        open={upgradeModalOpen}
        onClose={() => setUpgradeModalOpen(false)}
        theme={theme}
        accountStatus={accountStatus}
        blockMessage={upgradeBlockMessage}
        currentSavingsCents={result.savingsCents}
        apiBase={apiBase}
        clientId={clientId}
        savedEmail={savedEmail}
        sessionToken={sessionToken}
        initialMode={upgradeModalMode}
        prefillEmail={lastLoggedOutEmail}
        onAuthenticated={(nextStatus, email, nextSessionToken) => {
          setSavedEmail(email);
          setSessionToken(nextSessionToken);
          window.localStorage.setItem('cestavoa_email', email);
          window.localStorage.setItem('cestavoa_session_token', nextSessionToken);
          setAccountStatus(nextStatus);
          setUpgradeBlockMessage(null);
          setLoggedOutBannerVisible(false);
          setLastLoggedOutEmail(null);
        }}
      />
    </div>
  );
}
