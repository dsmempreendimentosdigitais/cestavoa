'use client';

import { useMemo, useState } from 'react';
import {
  RECIPE_CATEGORIES,
  RECIPES,
  type RecipeCategory,
  type RecipeItem,
} from '../data/recipes';
import type { ShowcaseTheme } from './ShowcaseCatalog';

interface RecipesBonusSectionProps {
  theme: ShowcaseTheme;
  hasFullAccess: boolean;
  onUseRecipeList: (recipe: RecipeItem, mode: 'replace' | 'append') => void;
  onRequireUpgrade: (message: string) => void;
}

export function RecipesBonusSection({
  theme,
  hasFullAccess,
  onUseRecipeList,
  onRequireUpgrade,
}: RecipesBonusSectionProps) {
  const [category, setCategory] = useState<RecipeCategory>('lanches');
  const [fitFilter, setFitFilter] = useState<'all' | 'fit' | 'trad'>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(RECIPES[0]?.id ?? null);

  const categoryRecipes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return RECIPES.filter((r) => {
      if (r.category !== category) return false;
      if (fitFilter === 'fit' && !r.isFit) return false;
      if (fitFilter === 'trad' && r.isFit) return false;
      if (
        q &&
        !r.title.toLowerCase().includes(q) &&
        !r.ingredients.some((ing) => ing.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [category, fitFilter, search]);

  const activeCategoryMeta = RECIPE_CATEGORIES.find((c) => c.id === category)!;

  return (
    <section className="space-y-4">
      <div className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${theme.border} ${theme.cardBg}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${theme.heroPill}`}>
                Bônus Exclusivo • 56 Receitas com Lista Pronta
              </span>
              {hasFullAccess ? (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#DCFCE7] text-[#166534]">
                  Acesso completo liberado ✓
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FEF3C7] text-[#92400E]">
                  1 amostra grátis por categoria • todas liberadas nos 7 dias grátis
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold mt-1">
              Escolha uma receita e jogue os ingredientes direto na comparação de BH
            </h2>
            <p className={`text-xs mt-0.5 ${theme.textMuted}`}>
              São 14 receitas por categoria (Lanches Fit e Tradicionais, Almoço, Janta e Sobremesas) já com a lista pronta para comprar mais barato.
            </p>
          </div>

          {!hasFullAccess && (
            <button
              type="button"
              onClick={() =>
                onRequireUpgrade(
                  'Cadastre seu e-mail grátis para liberar 7 dias com todos os recursos — incluindo todas as 56 receitas com listas automáticas (Lanches Fit e Tradicionais, Almoço, Janta e Sobremesas)!'
                )
              }
              className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${theme.ctaPrimary}`}
            >
              Liberar todas as 56 receitas →
            </button>
          )}
        </div>

        {/* Abas das 4 categorias (14 receitas cada) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {RECIPE_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                  active ? `${theme.winnerButton} border-transparent` : theme.presetBtn
                }`}
              >
                <div className="text-xs font-extrabold">{cat.label}</div>
                <div className={`text-[11px] ${active ? 'opacity-90' : theme.textMuted}`}>
                  {cat.subtitle}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between">
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'all', label: `Todas (${RECIPES.filter((r) => r.category === category).length})` },
              {
                id: 'fit',
                label: `Fit (${RECIPES.filter((r) => r.category === category && r.isFit).length})`,
              },
              {
                id: 'trad',
                label: `Tradicionais (${RECIPES.filter((r) => r.category === category && !r.isFit).length})`,
              },
            ].map((f) => {
              const active = fitFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFitFilter(f.id as 'all' | 'fit' | 'trad')}
                  className={`px-3 py-1 rounded-full border text-xs font-semibold transition cursor-pointer ${
                    active ? `${theme.winnerButton} border-transparent` : theme.presetBtn
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Buscar em ${activeCategoryMeta.label.toLowerCase()} ou por ingrediente...`}
            className={`sm:w-72 rounded-xl border px-3 py-1.5 text-xs ${theme.inputBg}`}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {categoryRecipes.map((recipe) => {
          const unlocked = hasFullAccess || Boolean(recipe.freeSample);
          const isExpanded = expandedId === recipe.id;

          return (
            <article
              key={recipe.id}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${theme.border} ${theme.cardBg}`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        recipe.isFit
                          ? 'bg-[#DCFCE7] text-[#166534]'
                          : 'bg-[#FFEDD5] text-[#C2410C]'
                      }`}
                    >
                      {recipe.isFit ? 'Fit' : 'Tradicional'}
                    </span>
                    <span className={`text-[11px] ${theme.textMuted}`}>
                      {recipe.prepTime} • {recipe.servings}
                    </span>
                  </div>

                  {unlocked ? (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#ECFDF5] text-[#15803D]">
                      {recipe.freeSample && !hasFullAccess ? 'Amostra grátis' : 'Liberada'}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF3C7] text-[#92400E]">
                      Bônus Pro 🔒
                    </span>
                  )}
                </div>

                <h3 className="font-extrabold text-sm sm:text-base">{recipe.title}</h3>
                <p className={`text-xs leading-relaxed ${theme.textSecondary}`}>
                  {recipe.description}
                </p>

                {unlocked ? (
                  <>
                    <div className={`rounded-xl border p-2.5 text-xs space-y-1 ${theme.border} ${theme.tableHeadBg}`}>
                      <div className="font-bold">
                        Lista de compras da receita ({recipe.ingredients.length} itens):
                      </div>
                      <ul className="flex flex-wrap gap-1.5 pt-0.5">
                        {recipe.ingredients.map((ing, i) => (
                          <li
                            key={i}
                            className={`px-2 py-0.5 rounded-md border text-[11px] ${theme.border} ${theme.cardBg}`}
                          >
                            {ing}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {isExpanded && (
                      <div className={`rounded-xl border p-3 text-xs space-y-1.5 ${theme.border}`}>
                        <div className="font-bold">Modo de preparo rápido:</div>
                        <ol className="list-decimal pl-4 space-y-1">
                          {recipe.steps.map((st, idx) => (
                            <li key={idx}>{st}</li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </>
                ) : (
                  <div className={`rounded-xl border border-dashed p-3 text-xs ${theme.border} ${theme.textMuted}`}>
                    Lista pronta com {recipe.ingredients.length} ingredientes + passo a passo disponível no{' '}
                    <strong>teste grátis de 7 dias</strong> ou <strong>Plano Pro (R$ 9,90/mês)</strong>.
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {unlocked ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onUseRecipeList(recipe, 'replace')}
                      className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${theme.winnerButton}`}
                    >
                      Comparar receita nos 3 mercados →
                    </button>
                    <button
                      type="button"
                      onClick={() => onUseRecipeList(recipe, 'append')}
                      className={`py-2 px-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${theme.presetBtn}`}
                    >
                      + Somar na lista
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : recipe.id)}
                      className={`py-2 px-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${theme.presetBtn}`}
                    >
                      {isExpanded ? 'Ocultar preparo' : 'Ver preparo'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onRequireUpgrade(
                        `A receita "${recipe.title}" e sua lista automática fazem parte do Bônus de 56 Receitas dos planos pagos (7 dias grátis, Pro R$ 9,90/mês ou Pix R$ 2,90).`
                      )
                    }
                    className={`w-full py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${theme.ctaPrimary}`}
                  >
                    Desbloquear receita + lista de compras 🔒
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
