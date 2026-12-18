'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  FALLBACK_SHOWCASE_ITEMS,
  type ShowcaseCategory,
  type ShowcaseProduct,
} from '../data/presets';

export interface ShowcaseTheme {
  cardBg: string;
  inputBg: string;
  tableHeadBg: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  heroPill: string;
  ctaPrimary: string;
  winnerAccent: string;
  winnerButton: string;
  presetBtn: string;
}

interface ShowcaseCatalogProps {
  apiBase: string;
  cep: string;
  theme: ShowcaseTheme;
  activeCategory: 'Todos' | ShowcaseCategory;
  basket: Record<string, number>;
  onChangeQty: (item: ShowcaseProduct, nextQty: number) => void;
  onCompareBasket: () => void;
  onSwitchToList: () => void;
}

function brl(cents: number): string {
  return 'R$ ' + (cents / 100).toFixed(2).replace('.', ',');
}

function CategoryGlyph({ category }: { category: ShowcaseCategory }) {
  switch (category) {
    case 'Hortifrúti':
      return <span aria-hidden="true" className="text-2xl">🍌</span>;
    case 'Açougue & Peixes':
      return <span aria-hidden="true" className="text-2xl">🥩</span>;
    case 'Laticínios & Frios':
      return <span aria-hidden="true" className="text-2xl">🧀</span>;
    case 'Mercearia & Grãos':
      return <span aria-hidden="true" className="text-2xl">🍚</span>;
    case 'Café & Matinais':
      return <span aria-hidden="true" className="text-2xl">☕</span>;
    case 'Padaria & Lanches':
      return <span aria-hidden="true" className="text-2xl">🍞</span>;
    case 'Bebidas':
      return <span aria-hidden="true" className="text-2xl">🥤</span>;
    case 'Limpeza':
      return <span aria-hidden="true" className="text-2xl">🧼</span>;
    default:
      return <span aria-hidden="true" className="text-2xl">🧻</span>;
  }
}

export function TrashSvg() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-4 h-4"
      aria-hidden="true"
    >
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

export function ShowcaseCatalog({
  apiBase,
  cep,
  theme,
  activeCategory,
  basket,
  onChangeQty,
  onCompareBasket,
  onSwitchToList,
}: ShowcaseCatalogProps) {
  const [items, setItems] = useState<ShowcaseProduct[]>(FALLBACK_SHOWCASE_ITEMS);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [search, setSearch] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const cleanCep = cep.replace(/\D/g, '') || '30130010';
    let cancelled = false;
    setLoadingPhotos(true);

    const params = new URLSearchParams({ cep: cleanCep });
    if (activeCategory !== 'Todos') {
      params.set('category', activeCategory);
    }

    fetch(`${apiBase}/v1/catalog/showcase?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { items?: ShowcaseProduct[] } | null) => {
        if (!cancelled && data?.items?.length) {
          setItems(data.items);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoadingPhotos(false);
      });

    return () => {
      cancelled = true;
    };
  }, [apiBase, cep, activeCategory]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const catOk = activeCategory === 'Todos' || item.category === activeCategory;
      const qOk =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.sampleBrand ?? '').toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [items, activeCategory, search]);

  const basketSummary = useMemo(() => {
    let distinctCount = 0;
    let totalUnits = 0;
    let minTotalCents = 0;
    for (const item of items) {
      const qty = basket[item.id] ?? 0;
      if (qty > 0) {
        distinctCount += 1;
        totalUnits += qty;
        if (item.minPriceCents) {
          minTotalCents += item.minPriceCents * qty;
        }
      }
    }
    return { distinctCount, totalUnits, minTotalCents };
  }, [items, basket]);

  return (
    <section className="space-y-4">
      <div className={`rounded-2xl border p-4 space-y-3 ${theme.border} ${theme.cardBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${theme.heroPill}`}>
                {activeCategory === 'Todos'
                  ? `Catálogo completo (${filteredItems.length} itens)`
                  : `${activeCategory} (${filteredItems.length} itens)`}
              </span>
              {loadingPhotos && (
                <span className={`text-xs ${theme.textMuted}`}>
                  Buscando fotos e preços salvos dos mercados de BH...
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-extrabold mt-1">
              Clique para adicionar à sua cesta e compare os 3 mercados no final
            </h2>
          </div>

          <button
            type="button"
            onClick={onSwitchToList}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${theme.presetBtn}`}
          >
            Ou colar lista pronta (WhatsApp / ChatGPT) →
          </button>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar em todo o catálogo (ex: banana caturra, patinho, café, sabão, ovos...)"
          className={`w-full rounded-xl border px-3 py-2 text-xs sm:text-sm ${theme.inputBg}`}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
        {filteredItems.map((item) => {
          const qty = basket[item.id] ?? 0;
          const showImg = Boolean(item.imageUrl && !failedImages[item.id]);
          const storeCount = item.availableStores?.length ?? 0;

          return (
            <article
              key={item.id}
              className={`rounded-2xl border p-3 flex flex-col justify-between gap-2.5 transition ${
                qty > 0 ? 'border-2 border-[#15803D] shadow-sm' : theme.border
              } ${theme.cardBg}`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold truncate ${theme.tableHeadBg}`}
                  >
                    {item.category}
                  </span>
                  {item.discountPercent && item.discountPercent >= 5 && (
                    <span className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-[#DCFCE7] text-[#166534] shrink-0">
                      -{item.discountPercent}%
                    </span>
                  )}
                </div>

                <div className="h-28 w-full rounded-xl bg-white border border-[#F1F5F9] flex items-center justify-center overflow-hidden p-2">
                  {showImg ? (
                    <img
                      src={item.imageUrl!}
                      alt={item.sampleName ?? item.name}
                      loading="lazy"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-center">
                      <CategoryGlyph category={item.category} />
                      <span className="text-[11px] text-[#64748B] font-medium">
                        {item.unit}
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="font-bold text-xs sm:text-sm leading-snug">{item.name}</h3>
                  <div className={`text-xs truncate ${theme.textMuted}`}>
                    {item.unit}
                    {item.sampleBrand ? ` • ${item.sampleBrand}` : ''}
                  </div>
                  {storeCount > 0 && (
                    <div className={`text-[11px] ${theme.textMuted}`}>
                      Disponível em {storeCount} {storeCount === 1 ? 'mercado' : 'mercados'}
                    </div>
                  )}
                </div>
              </div>

              <div className={`space-y-2 pt-2 border-t ${theme.border}`}>
                {item.minPriceCents ? (
                  <div>
                    <div className={`text-[11px] ${theme.textMuted}`}>
                      Menor preço agora{item.storeName ? ` (${item.storeName})` : ''}
                    </div>
                    <div className="flex items-baseline justify-between gap-1">
                      <span className={`text-sm sm:text-base font-extrabold tabular-nums ${theme.winnerAccent}`}>
                        {brl(item.minPriceCents)}
                      </span>
                      {item.maxPriceCents && item.maxPriceCents > item.minPriceCents && (
                        <span className={`text-[11px] tabular-nums ${theme.textMuted}`}>
                          até {brl(item.maxPriceCents)}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className={`text-xs ${theme.textMuted}`}>
                    Adicione para cotar nos 3 mercados
                  </div>
                )}

                {qty === 0 ? (
                  <button
                    type="button"
                    onClick={() => onChangeQty(item, 1)}
                    className={`w-full py-2 rounded-xl text-xs font-bold transition cursor-pointer ${theme.winnerButton}`}
                  >
                    + Adicionar
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <div
                      className={`flex-1 flex items-center justify-between gap-1 rounded-xl border border-[#15803D] p-1 ${theme.tableHeadBg}`}
                    >
                      <button
                        type="button"
                        onClick={() => onChangeQty(item, qty - 1)}
                        aria-label={
                          qty <= 1
                            ? `Zerar e excluir ${item.name}`
                            : `Diminuir ${item.name}`
                        }
                        title={qty <= 1 ? 'Zerar e remover da cesta' : 'Diminuir quantidade'}
                        className="w-7 h-7 rounded-lg font-extrabold text-sm hover:bg-black/5 cursor-pointer"
                      >
                        −
                      </button>
                      <span className="text-xs font-extrabold tabular-nums">{qty}x</span>
                      <button
                        type="button"
                        onClick={() => onChangeQty(item, qty + 1)}
                        aria-label={`Aumentar ${item.name}`}
                        className="w-7 h-7 rounded-lg font-extrabold text-sm hover:bg-black/5 cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onChangeQty(item, 0)}
                      aria-label={`Excluir ${item.name} da cesta`}
                      title="Excluir item da cesta"
                      className="p-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] hover:bg-[#FEE2E2] transition cursor-pointer"
                    >
                      <TrashSvg />
                    </button>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {basketSummary.distinctCount > 0 && (
        <div
          className={`sticky bottom-3 z-20 rounded-2xl border-2 border-[#15803D] p-3.5 shadow-xl flex flex-wrap items-center justify-between gap-3 ${theme.cardBg}`}
        >
          <div className="flex items-center gap-3">
            <span className="px-3 py-1.5 rounded-xl bg-[#DCFCE7] text-[#166534] font-extrabold text-xs sm:text-sm tabular-nums">
              {basketSummary.distinctCount}{' '}
              {basketSummary.distinctCount === 1 ? 'item' : 'itens'} ({basketSummary.totalUnits} un.)
            </span>
            <div className="text-xs">
              <div className={theme.textMuted}>Cesta pronta para comparar nos 3 mercados</div>
              {basketSummary.minTotalCents > 0 && (
                <div className="font-extrabold tabular-nums">
                  Estimativa a partir de {brl(basketSummary.minTotalCents)}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onCompareBasket}
            className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${theme.ctaPrimary}`}
          >
            Ir para cesta e comparar nos 3 mercados →
          </button>
        </div>
      )}
    </section>
  );
}
