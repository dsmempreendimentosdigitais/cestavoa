'use client';

import { useCallback, useEffect, useState } from 'react';

interface AdminMetrics {
  generatedAt: string;
  diagnostics?: { storage: 'supabase' | 'memory'; errors: string[] };
  visits: { today: number; last7Days: number; last30Days: number; total: number };
  trafficSources?: {
    bySource: Array<{ source: string; medium: string; visits: number }>;
    byCampaign: Array<{
      campaign: string;
      source: string;
      content: string | null;
      visits: number;
    }>;
    recent: Array<{
      path: string;
      source: string;
      medium: string | null;
      campaign: string | null;
      content: string | null;
      referrer: string | null;
      createdAt: string;
    }>;
  };
  accounts: {
    total: number;
    verifiedEmails: number;
    marketingOptIn: number;
    byPlan: { trial: number; free: number; pro: number; activePixPass: number };
    recent: Array<{
      accountKey: string;
      email: string | null;
      plan: string;
      marketingOptIn: boolean;
      emailVerifiedAt: string | null;
      trialEndsAt: string | null;
      totalSavedCents: number;
      comparisonsCount: number;
    }>;
  };
  comparisons: {
    total: number;
    today: number;
    last7Days: number;
    totalSavingsCents: number;
    cartLinkClicks: number;
    recent: Array<{
      id: string;
      cep: string;
      itemCount: number;
      cheapestStoreName: string;
      savingsCents: number;
      createdAt: string;
    }>;
  };
  upgradeIntents: {
    total: number;
    byPlan: Record<string, number>;
    recent: Array<{
      email: string | null;
      planChoice: string;
      estimatedSavingsCents: number;
      createdAt: string;
    }>;
  };
  reviews: {
    total: number;
    averageRating: number;
    list: Array<{
      id: string;
      email: string;
      authorName: string | null;
      rating: number;
      comment: string | null;
      approved: boolean;
      createdAt: string;
    }>;
  };
  support: {
    openCount: number;
    total: number;
    list: Array<{
      id: string;
      email: string;
      name: string | null;
      category: 'duvida' | 'sugestao' | 'reclamacao';
      message: string;
      status: 'open' | 'resolved';
      createdAt: string;
    }>;
  };
  feedbacks: Array<{
    rawText: string;
    storeId: string;
    wrongSku: string;
    createdAt?: string;
  }>;
  payments?: {
    total: number;
    approvedCount: number;
    pendingCount: number;
    totalRevenueCents: number;
    recent: Array<{
      id: string;
      email: string;
      planChoice: string;
      amountCents: number;
      paymentMethod: string | null;
      status: string;
      createdAt: string;
      paidAt: string | null;
    }>;
  };
}

function brl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminPage() {
  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState('cestavoa@gmail.com');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [utmPreset, setUtmPreset] = useState('meta_ads');
  const [utmCampaignInput, setUtmCampaignInput] = useState('bh_sacolao_3mercados');
  const [utmContentInput, setUtmContentInput] = useState('video_01');
  const [utmCopied, setUtmCopied] = useState(false);
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [syncingCatalog, setSyncingCatalog] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (authToken: string) => {
      setLoading(true);
      try {
        const res = await fetch(`${apiBase}/v1/admin/dashboard`, {
          headers: { 'x-admin-token': authToken },
        });
        if (res.status === 401) {
          window.sessionStorage.removeItem('cestavoa_admin_token');
          setToken(null);
          setMetrics(null);
          return;
        }
        const data = (await res.json()) as {
          ok?: boolean;
          adminEmail?: string;
          metrics?: AdminMetrics;
          error?: string;
        };
        if (res.ok && data.metrics) {
          setMetrics(data.metrics);
          setAdminEmail(data.adminEmail ?? null);
        } else {
          setAuthError(data.error ?? 'Erro ao carregar painel.');
        }
      } catch {
        setAuthError('Sem conexão com a API.');
      } finally {
        setLoading(false);
      }
    },
    [apiBase]
  );

  useEffect(() => {
    const saved = window.sessionStorage.getItem('cestavoa_admin_token');
    if (saved) {
      setToken(saved);
      void loadDashboard(saved);
    }
  }, [loadDashboard]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setAuthError(null);
    try {
      const res = await fetch(`${apiBase}/v1/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        email?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setAuthError(data.error ?? 'Credenciais inválidas.');
        return;
      }
      window.sessionStorage.setItem('cestavoa_admin_token', data.token);
      setToken(data.token);
      setAdminEmail(data.email ?? email);
      setPassword('');
      await loadDashboard(data.token);
    } catch {
      setAuthError('Não foi possível conectar com a API.');
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    window.sessionStorage.removeItem('cestavoa_admin_token');
    setToken(null);
    setMetrics(null);
  }

  async function handleResolveSupport(id: string) {
    if (!token) return;
    await fetch(`${apiBase}/v1/admin/support/${id}/resolve`, {
      method: 'POST',
      headers: { 'x-admin-token': token },
    });
    await loadDashboard(token);
  }

  async function handleToggleReview(id: string, approved: boolean) {
    if (!token) return;
    await fetch(`${apiBase}/v1/admin/reviews/${id}/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': token },
      body: JSON.stringify({ approved }),
    });
    await loadDashboard(token);
  }

  async function handleSyncCatalog() {
    if (!token) return;
    setSyncingCatalog(true);
    setSyncMsg(null);
    try {
      const res = await fetch(`${apiBase}/v1/admin/catalog/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-token': token },
        body: JSON.stringify({ force: false }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        syncedCount?: number;
        totalCount?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setSyncMsg(data.error ?? 'Erro ao sincronizar catálogo.');
        return;
      }
      setSyncMsg(
        `Catálogo sincronizado! ${data.syncedCount ?? 0} atualizados (${data.totalCount ?? 0} itens salvos no banco).`
      );
    } catch {
      setSyncMsg('Sem conexão com a API.');
    } finally {
      setSyncingCatalog(false);
    }
  }

  if (!token) {
    return (
      <main className="min-h-screen bg-[#FAF8F4] text-[#1C1917] flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm bg-[#FFFDF9] border border-[#E7E2D8] rounded-2xl p-6 space-y-4 shadow-sm"
        >
          <div className="text-center">
            <img
              src="/logo.png"
              alt="Cesta Voa"
              className="h-24 w-auto mx-auto mb-3 object-contain"
            />
            <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#DCFCE7] text-[#166534]">
              Administração Cestavoa
            </span>
            <h1 className="text-xl font-extrabold mt-2 text-[#14532D]">Painel Administrativo</h1>
            <p className="text-xs text-[#78716C] mt-1">
              Entre com seu e-mail e senha de administrador configurados no servidor.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#57534E]">E-mail</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[#D6D3CD] bg-[#FAF8F4] px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#57534E]">Senha</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-[#D6D3CD] bg-[#FAF8F4] px-3 py-2 text-sm"
            />
          </div>

          {authError && <p className="text-xs font-medium text-[#DC2626]">{authError}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl text-sm font-bold bg-[#15803D] hover:bg-[#166534] text-white transition disabled:opacity-60"
          >
            {loading ? 'Entrando...' : 'Entrar no painel'}
          </button>

          <div className="text-center">
            <a href="/" className="text-xs underline text-[#78716C]">
              ← Voltar para cestavoa.com.br
            </a>
          </div>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#FAF8F4] text-[#1C1917] pb-12">
      <header className="bg-[#FFFDF9] border-b border-[#E7E2D8]">
        <div className="max-w-6xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/logo-mark.png"
              alt="Cesta Voa"
              width={40}
              height={40}
              className="w-10 h-10 object-contain shrink-0"
            />
            <div>
              <div className="font-extrabold text-lg text-[#14532D]">
                Painel Administrativo — Cestavoa
              </div>
              <div className="text-xs text-[#78716C]">
                Conectado como {adminEmail ?? email}
                {metrics ? ` • Atualizado ${fmtDate(metrics.generatedAt)}` : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncingCatalog}
              onClick={handleSyncCatalog}
              className="px-3 py-1.5 rounded-xl border border-[#15803D] text-[#15803D] text-xs font-bold bg-[#ECFDF5] disabled:opacity-50 cursor-pointer"
            >
              {syncingCatalog ? 'Sincronizando fotos...' : 'Sincronizar Catálogo (Fotos)'}
            </button>
            <a
              href="/"
              className="px-3 py-1.5 rounded-xl border border-[#E7E2D8] text-xs font-semibold bg-[#FAF8F4]"
            >
              Ver site
            </a>
            <button
              type="button"
              disabled={loading}
              onClick={() => token && loadDashboard(token)}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#15803D] text-white disabled:opacity-50"
            >
              {loading ? 'Atualizando...' : 'Atualizar dados'}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-xl border border-[#E7E2D8] text-xs font-semibold"
            >
              Sair
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {syncMsg && (
          <div className="rounded-xl border border-[#15803D] bg-[#ECFDF5] text-[#14532D] px-4 py-2.5 text-xs font-semibold">
            {syncMsg}
          </div>
        )}
        {metrics?.diagnostics && metrics.diagnostics.errors.length > 0 && (
          <div className="rounded-2xl border border-[#DC2626] bg-[#FEF2F2] text-[#991B1B] p-4 text-xs space-y-1">
            <div className="font-bold">
              Atenção: erro ao consultar o banco ({metrics.diagnostics.storage})
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {metrics.diagnostics.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
            <p className="pt-1 text-[#7F1D1D]">
              Confira se a variável <code>SUPABASE_SERVICE_KEY</code> no Render é a{' '}
              <strong>Secret key nova</strong> do Supabase e se todas as migrations SQL (
              <code>001</code> a <code>004</code>) já foram executadas.
            </p>
          </div>
        )}

        {metrics?.diagnostics &&
          metrics.diagnostics.storage === 'supabase' &&
          metrics.diagnostics.errors.length === 0 && (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-[#DCFCE7] text-[#166534]">
              Supabase conectado • todas as tabelas OK
            </div>
          )}

        {metrics && (
          <>
            {/* KPIs principais */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#FFFDF9] border border-[#E7E2D8] rounded-2xl p-4">
                <div className="text-xs font-bold text-[#78716C] uppercase">Acessos no site</div>
                <div className="text-2xl font-extrabold mt-1 tabular-nums">
                  {metrics.visits.total}
                </div>
                <div className="text-xs text-[#57534E] mt-1">
                  Hoje: <strong>{metrics.visits.today}</strong> • 7d:{' '}
                  <strong>{metrics.visits.last7Days}</strong> • 30d:{' '}
                  <strong>{metrics.visits.last30Days}</strong>
                </div>
              </div>

              <div className="bg-[#FFFDF9] border border-[#E7E2D8] rounded-2xl p-4">
                <div className="text-xs font-bold text-[#78716C] uppercase">Cadastros &amp; Planos</div>
                <div className="text-2xl font-extrabold mt-1 tabular-nums">
                  {metrics.accounts.verifiedEmails}{' '}
                  <span className="text-xs font-normal text-[#78716C]">
                    e-mails ({metrics.accounts.total} contas)
                  </span>
                </div>
                <div className="text-xs text-[#57534E] mt-1">
                  Trial: <strong>{metrics.accounts.byPlan.trial}</strong> • Grátis:{' '}
                  <strong>{metrics.accounts.byPlan.free}</strong> • Pro:{' '}
                  <strong>{metrics.accounts.byPlan.pro}</strong> • Opt-in:{' '}
                  <strong>{metrics.accounts.marketingOptIn}</strong>
                </div>
              </div>

              <div className="bg-[#FFFDF9] border border-[#E7E2D8] rounded-2xl p-4">
                <div className="text-xs font-bold text-[#78716C] uppercase">Consultas &amp; Cliques</div>
                <div className="text-2xl font-extrabold mt-1 tabular-nums">
                  {metrics.comparisons.total}
                </div>
                <div className="text-xs text-[#57534E] mt-1">
                  Hoje: <strong>{metrics.comparisons.today}</strong> • Cliques carrinho:{' '}
                  <strong>{metrics.comparisons.cartLinkClicks}</strong> • Economia:{' '}
                  <strong>{brl(metrics.comparisons.totalSavingsCents)}</strong>
                </div>
              </div>

              <div className="bg-[#FFFDF9] border border-[#E7E2D8] rounded-2xl p-4">
                <div className="text-xs font-bold text-[#78716C] uppercase">Avaliações &amp; Suporte</div>
                <div className="text-2xl font-extrabold mt-1 tabular-nums">
                  ★ {metrics.reviews.averageRating.toFixed(1)}{' '}
                  <span className="text-xs font-normal text-[#78716C]">
                    ({metrics.reviews.total})
                  </span>
                </div>
                <div className="text-xs text-[#57534E] mt-1">
                  Mensagens abertas: <strong>{metrics.support.openCount}</strong> /{' '}
                  {metrics.support.total}
                </div>
              </div>
            </div>

            {/* Origem de Tráfego & Gerador de Links UTM */}
            <div className="bg-[#FFFDF9] border border-[#E7E2D8] rounded-2xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-[#14532D]">
                    Origem de Tráfego &amp; Campanhas (UTM — últimos 30 dias)
                  </h2>
                  <p className="text-xs text-[#78716C]">
                    Veja exatamente quantos acessos vieram de Meta Ads, Google Ads, Instagram, TikTok ou parceiros e gere links rastreados.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="border border-[#EFEAE0] rounded-xl p-3 space-y-2">
                  <div className="text-xs font-bold text-[#57534E]">Visitas por canal</div>
                  {metrics.trafficSources && metrics.trafficSources.bySource.length > 0 ? (
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-[#EFEAE0] text-[#78716C]">
                          <th className="py-1.5 pr-2">Origem</th>
                          <th className="py-1.5 pr-2">Meio</th>
                          <th className="py-1.5 text-right">Visitas</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFEAE0]">
                        {metrics.trafficSources.bySource.map((s, idx) => (
                          <tr key={idx}>
                            <td className="py-1.5 pr-2 font-semibold">{s.source}</td>
                            <td className="py-1.5 pr-2 text-[#78716C]">{s.medium}</td>
                            <td className="py-1.5 text-right font-bold tabular-nums">{s.visits}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="text-xs text-[#78716C]">Nenhuma visita registrada nos últimos 30 dias.</p>
                  )}
                </div>

                <div className="border border-[#EFEAE0] rounded-xl p-3 space-y-2">
                  <div className="text-xs font-bold text-[#57534E]">Campanhas &amp; Criativos (UTM)</div>
                  {metrics.trafficSources && metrics.trafficSources.byCampaign.length > 0 ? (
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-[#EFEAE0] text-[#78716C]">
                          <th className="py-1.5 pr-2">Campanha</th>
                          <th className="py-1.5 pr-2">Canal</th>
                          <th className="py-1.5 pr-2">Criativo</th>
                          <th className="py-1.5 text-right">Visitas</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFEAE0]">
                        {metrics.trafficSources.byCampaign.map((c, idx) => (
                          <tr key={idx}>
                            <td className="py-1.5 pr-2 font-semibold">{c.campaign}</td>
                            <td className="py-1.5 pr-2 text-[#78716C]">{c.source}</td>
                            <td className="py-1.5 pr-2 text-[#78716C]">{c.content ?? '—'}</td>
                            <td className="py-1.5 text-right font-bold tabular-nums">{c.visits}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="text-xs text-[#78716C]">
                      Nenhum clique com UTM ainda. Use o gerador abaixo para seus anúncios e bio.
                    </p>
                  )}
                </div>
              </div>

              {(() => {
                const presetMap: Record<string, { source: string; medium: string }> = {
                  meta_ads: { source: 'meta', medium: 'paid_social' },
                  google_ads: { source: 'google', medium: 'cpc' },
                  instagram_bio: { source: 'instagram', medium: 'organic' },
                  tiktok_bio: { source: 'tiktok', medium: 'organic' },
                  parceiro_nutri: { source: 'parceiro', medium: 'referral' },
                  whatsapp_bh: { source: 'whatsapp', medium: 'community' },
                };
                const chosen = presetMap[utmPreset] ?? presetMap.meta_ads;
                const utmQuery = new URLSearchParams({
                  utm_source: chosen.source,
                  utm_medium: chosen.medium,
                  ...(utmCampaignInput.trim()
                    ? { utm_campaign: utmCampaignInput.trim().toLowerCase().replace(/\s+/g, '_') }
                    : {}),
                  ...(utmContentInput.trim()
                    ? { utm_content: utmContentInput.trim().toLowerCase().replace(/\s+/g, '_') }
                    : {}),
                });
                const generatedUtmUrl = `https://cestavoa.com.br/?${utmQuery.toString()}`;
                return (
                  <div className="rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] p-3 space-y-2.5">
                    <div className="text-xs font-bold text-[#14532D]">
                      Gerador rápido de Link Rastreado (UTM)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#57534E] mb-1">
                          Canal
                        </label>
                        <select
                          value={utmPreset}
                          onChange={(e) => setUtmPreset(e.target.value)}
                          className="w-full rounded-lg border border-[#D6D3CD] bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="meta_ads">Meta Ads (Instagram/Facebook)</option>
                          <option value="google_ads">Google Ads (Pesquisa)</option>
                          <option value="instagram_bio">Instagram Orgânico (Bio/Stories)</option>
                          <option value="tiktok_bio">TikTok (Bio)</option>
                          <option value="parceiro_nutri">Nutricionista / Influenciador BH</option>
                          <option value="whatsapp_bh">Grupos WhatsApp / Condomínios</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#57534E] mb-1">
                          Campanha / Parceiro
                        </label>
                        <input
                          type="text"
                          value={utmCampaignInput}
                          onChange={(e) => setUtmCampaignInput(e.target.value)}
                          placeholder="ex: bh_sacolao_3mercados"
                          className="w-full rounded-lg border border-[#D6D3CD] bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#57534E] mb-1">
                          Criativo / Anúncio
                        </label>
                        <input
                          type="text"
                          value={utmContentInput}
                          onChange={(e) => setUtmContentInput(e.target.value)}
                          placeholder="ex: video_chatgpt"
                          className="w-full rounded-lg border border-[#D6D3CD] bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="flex-1 min-w-[220px] rounded-lg border border-[#E7E2D8] bg-white px-2.5 py-1.5 text-[11px] text-[#44403C] break-all">
                        {generatedUtmUrl}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(generatedUtmUrl);
                          setUtmCopied(true);
                          window.setTimeout(() => setUtmCopied(false), 2000);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#15803D] text-white text-xs font-bold shrink-0 cursor-pointer"
                      >
                        {utmCopied ? 'Copiado!' : 'Copiar link UTM'}
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Pagamentos & Receita (Mercado Pago) */}
            {metrics.payments && (
              <div className="bg-[#FFFDF9] border border-[#E7E2D8] rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-extrabold text-[#14532D]">
                    Pagamentos &amp; Receita (Mercado Pago)
                  </h2>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-[#DCFCE7] text-[#166534] font-bold">
                      Receita aprovada: {brl(metrics.payments.totalRevenueCents)}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#FAF8F4] border border-[#E7E2D8]">
                      Aprovados: <strong>{metrics.payments.approvedCount}</strong>
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#FAF8F4] border border-[#E7E2D8]">
                      Pendentes: <strong>{metrics.payments.pendingCount}</strong>
                    </span>
                  </div>
                </div>
                {metrics.payments.recent.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-[#EFEAE0] text-[#78716C]">
                          <th className="py-2 pr-3">E-mail</th>
                          <th className="py-2 pr-3">Plano</th>
                          <th className="py-2 pr-3">Meio</th>
                          <th className="py-2 pr-3">Valor</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2">Data</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFEAE0]">
                        {metrics.payments.recent.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2 pr-3">{p.email}</td>
                            <td className="py-2 pr-3 font-semibold">{p.planChoice}</td>
                            <td className="py-2 pr-3 uppercase">{p.paymentMethod ?? '—'}</td>
                            <td className="py-2 pr-3 font-bold">{brl(p.amountCents)}</td>
                            <td className="py-2 pr-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                  p.status === 'approved'
                                    ? 'bg-[#DCFCE7] text-[#166534]'
                                    : p.status === 'rejected' || p.status === 'error'
                                      ? 'bg-[#FEE2E2] text-[#991B1B]'
                                      : 'bg-[#FEF3C7] text-[#92400E]'
                                }`}
                              >
                                {p.status}
                              </span>
                            </td>
                            <td className="py-2 text-[#78716C]">{fmtDate(p.paidAt ?? p.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-[#78716C]">Nenhum pagamento processado ainda.</p>
                )}
              </div>
            )}

            {/* Intenções de compra */}
            <div className="bg-[#FFFDF9] border border-[#E7E2D8] rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-[#14532D]">
                  Intenções de assinatura / Pix ({metrics.upgradeIntents.total})
                </h2>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-[#FAF8F4] border border-[#E7E2D8]">
                    Pro R$ 9,90/mês: <strong>{metrics.upgradeIntents.byPlan.pro_monthly ?? 0}</strong>
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-[#FAF8F4] border border-[#E7E2D8]">
                    Pro R$ 79/ano: <strong>{metrics.upgradeIntents.byPlan.pro_yearly ?? 0}</strong>
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-[#FAF8F4] border border-[#E7E2D8]">
                    Pix R$ 2,90: <strong>{metrics.upgradeIntents.byPlan.pix_single ?? 0}</strong>
                  </span>
                </div>
              </div>
              {metrics.upgradeIntents.recent.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-[#EFEAE0] text-[#78716C]">
                        <th className="py-2 pr-3">E-mail</th>
                        <th className="py-2 pr-3">Plano</th>
                        <th className="py-2 pr-3">Economia est.</th>
                        <th className="py-2">Data</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFEAE0]">
                      {metrics.upgradeIntents.recent.map((u, idx) => (
                        <tr key={idx}>
                          <td className="py-2 pr-3">{u.email ?? 'Anônimo'}</td>
                          <td className="py-2 pr-3 font-semibold">{u.planChoice}</td>
                          <td className="py-2 pr-3">{brl(u.estimatedSavingsCents)}</td>
                          <td className="py-2 text-[#78716C]">{fmtDate(u.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-[#78716C]">Nenhum clique nos planos pagos ainda.</p>
              )}
            </div>

            {/* Suporte e Avaliações */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-[#FFFDF9] border border-[#E7E2D8] rounded-2xl p-4 space-y-3">
                <h2 className="text-base font-extrabold text-[#14532D]">
                  Dúvidas, Sugestões e Reclamações ({metrics.support.openCount} abertas)
                </h2>
                {metrics.support.list.length > 0 ? (
                  <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                    {metrics.support.list.map((m) => (
                      <div key={m.id} className="rounded-xl border border-[#E7E2D8] p-3 text-xs space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded font-bold bg-[#FFEDD5] text-[#C2410C] uppercase">
                              {m.category}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded font-semibold ${
                                m.status === 'resolved'
                                  ? 'bg-[#DCFCE7] text-[#166534]'
                                  : 'bg-[#FEF3C7] text-[#92400E]'
                              }`}
                            >
                              {m.status === 'resolved' ? 'Resolvida' : 'Aberta'}
                            </span>
                          </div>
                          <span className="text-[#78716C]">{fmtDate(m.createdAt)}</span>
                        </div>
                        <div className="font-semibold">
                          {m.name ? `${m.name} • ` : ''}
                          {m.email}
                        </div>
                        <p className="text-[#44403C] whitespace-pre-wrap">{m.message}</p>
                        <div className="flex items-center gap-2 pt-1">
                          <a
                            href={`mailto:${m.email}?subject=${encodeURIComponent('Re: Contato Cestavoa')}`}
                            className="px-2.5 py-1 rounded-lg border border-[#E7E2D8] font-semibold bg-[#FAF8F4]"
                          >
                            Responder por e-mail
                          </a>
                          {m.status === 'open' && (
                            <button
                              type="button"
                              onClick={() => handleResolveSupport(m.id)}
                              className="px-2.5 py-1 rounded-lg font-bold bg-[#15803D] text-white"
                            >
                              Marcar resolvida
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#78716C]">Nenhuma mensagem recebida ainda.</p>
                )}
              </div>

              <div className="bg-[#FFFDF9] border border-[#E7E2D8] rounded-2xl p-4 space-y-3">
                <h2 className="text-base font-extrabold text-[#14532D]">
                  Avaliações dos Clientes ({metrics.reviews.total})
                </h2>
                {metrics.reviews.list.length > 0 ? (
                  <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                    {metrics.reviews.list.map((rev) => (
                      <div key={rev.id} className="rounded-xl border border-[#E7E2D8] p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold">
                            {rev.authorName || rev.email}{' '}
                            <span className="text-[#F59E0B]">{'★'.repeat(rev.rating)}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleReview(rev.id, !rev.approved)}
                            className="px-2 py-0.5 rounded border border-[#E7E2D8] font-semibold"
                          >
                            {rev.approved ? 'Visível (Ocultar)' : 'Oculta (Exibir)'}
                          </button>
                        </div>
                        <div className="text-[#78716C]">
                          {rev.email} • {fmtDate(rev.createdAt)}
                        </div>
                        {rev.comment && <p className="text-[#44403C]">{rev.comment}</p>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#78716C]">Nenhuma avaliação publicada ainda.</p>
                )}
              </div>
            </div>

            {/* Contas recentes + Últimas consultas + Reportes */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-[#FFFDF9] border border-[#E7E2D8] rounded-2xl p-4 space-y-3">
                <h2 className="text-base font-extrabold text-[#14532D]">Contas recentes</h2>
                <div className="overflow-x-auto max-h-80 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-[#EFEAE0] text-[#78716C]">
                        <th className="py-2 pr-2">Conta / E-mail</th>
                        <th className="py-2 pr-2">Plano</th>
                        <th className="py-2 pr-2">Comp.</th>
                        <th className="py-2">Opt-in</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFEAE0]">
                      {metrics.accounts.recent.map((a) => (
                        <tr key={a.accountKey}>
                          <td className="py-1.5 pr-2 truncate max-w-[190px]">
                            {a.email ?? a.accountKey}
                          </td>
                          <td className="py-1.5 pr-2 font-semibold">{a.plan}</td>
                          <td className="py-1.5 pr-2">{a.comparisonsCount}</td>
                          <td className="py-1.5">{a.marketingOptIn ? 'Sim' : 'Não'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-[#FFFDF9] border border-[#E7E2D8] rounded-2xl p-4 space-y-3">
                <h2 className="text-base font-extrabold text-[#14532D]">
                  Últimas comparações &amp; Reportes de item errado
                </h2>
                <div className="overflow-x-auto max-h-52 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-[#EFEAE0] text-[#78716C]">
                        <th className="py-2 pr-2">CEP</th>
                        <th className="py-2 pr-2">Itens</th>
                        <th className="py-2 pr-2">1º Mercado</th>
                        <th className="py-2">Economia</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFEAE0]">
                      {metrics.comparisons.recent.map((c) => (
                        <tr key={c.id}>
                          <td className="py-1.5 pr-2">{c.cep}</td>
                          <td className="py-1.5 pr-2">{c.itemCount}</td>
                          <td className="py-1.5 pr-2">{c.cheapestStoreName}</td>
                          <td className="py-1.5 font-semibold">{brl(c.savingsCents)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {metrics.feedbacks.length > 0 && (
                  <div className="pt-2 border-t border-[#EFEAE0] space-y-1">
                    <div className="text-xs font-bold text-[#78716C]">
                      Itens reportados como errados ({metrics.feedbacks.length})
                    </div>
                    {metrics.feedbacks.slice(0, 6).map((f, i) => (
                      <div key={i} className="text-xs text-[#57534E]">
                        <strong>{f.storeId}</strong>: &ldquo;{f.rawText}&rdquo; (SKU {f.wrongSku})
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
