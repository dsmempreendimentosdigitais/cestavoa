'use client';

import { useState } from 'react';

export type PlanTier = 'trial' | 'free' | 'pro';
export type UpgradePlanChoice = 'pro_monthly' | 'pro_yearly' | 'pix_single';

export interface AccountStatus {
  accountId: string;
  email: string | null;
  authenticated: boolean;
  plan: PlanTier;
  trialUsed: boolean;
  trialEndsAt: string | null;
  trialDaysRemaining: number;
  monthKey: string;
  comparisonsUsedThisMonth: number;
  freeComparisonsLimit: number;
  freeMaxItems: number;
  activePixPassUntil: string | null;
  hasFullAccess: boolean;
  totalSavedCents: number;
  comparisonsCount: number;
}

export interface UpgradeModalTheme {
  cardBg: string;
  border: string;
  inputBg: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  heroPill: string;
  winnerCard: string;
  winnerAccent: string;
  winnerTitle: string;
  winnerSub: string;
  winnerButton: string;
  ctaPrimary: string;
  presetBtn: string;
}

interface UpgradeModalProps {
  open: boolean;
  onClose: () => void;
  theme: UpgradeModalTheme;
  accountStatus: AccountStatus;
  blockMessage: string | null;
  currentSavingsCents: number;
  apiBase: string;
  clientId: string;
  savedEmail: string | null;
  onTrialActivated: (status: AccountStatus, email: string) => void;
}

function brl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function UpgradeModal({
  open,
  onClose,
  theme,
  accountStatus,
  blockMessage,
  currentSavingsCents,
  apiBase,
  clientId,
  savedEmail,
  onTrialActivated,
}: UpgradeModalProps) {
  const [emailInput, setEmailInput] = useState(savedEmail ?? accountStatus.email ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const shownSavings = Math.max(currentSavingsCents, accountStatus.totalSavedCents);

  async function handleActivateTrial(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Informe um e-mail válido para ativar os 7 dias grátis.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const res = await fetch(`${apiBase}/v1/account/trial`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-cestavoa-client': clientId,
          ...(cleanEmail ? { 'x-cestavoa-email': cleanEmail } : {}),
        },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = (await res.json()) as {
        status?: AccountStatus;
        alreadyUsed?: boolean;
        error?: string;
      };
      if (!res.ok || !data.status) {
        setErrorMsg(data.error ?? 'Não foi possível ativar o trial agora.');
        return;
      }
      if (data.alreadyUsed) {
        setErrorMsg(
          'Este e-mail já utilizou os 7 dias grátis anteriormente. Escolha Pro ou Pix R$ 2,90 abaixo.'
        );
        return;
      }
      onTrialActivated(data.status, cleanEmail);
      onClose();
    } catch {
      setErrorMsg('Sem conexão com a API para ativar agora. Tente novamente em instantes.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePlanIntent(planChoice: UpgradePlanChoice) {
    const cleanEmail = emailInput.trim().toLowerCase();
    setSubmitting(true);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const res = await fetch(`${apiBase}/v1/account/upgrade-intent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-cestavoa-client': clientId,
          ...(cleanEmail ? { 'x-cestavoa-email': cleanEmail } : {}),
        },
        body: JSON.stringify({
          ...(cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
            ? { email: cleanEmail }
            : {}),
          planChoice,
          estimatedSavingsCents: shownSavings,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Não foi possível registrar seu pedido agora.');
        return;
      }
      setFeedbackMsg(
        data.message ??
          'Interesse registrado! Assim que liberarmos o checkout Pix/cartão, enviaremos no seu e-mail.'
      );
    } catch {
      setErrorMsg('Não foi possível conectar com a API agora.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Planos e 7 dias grátis Cestavoa"
    >
      <div
        className={`w-full max-w-lg rounded-2xl border p-5 space-y-4 shadow-xl ${theme.border} ${theme.cardBg} ${theme.textPrimary}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${theme.heroPill}`}>
              Planos Cestavoa
            </span>
            <h2 className="text-lg font-extrabold mt-1">
              Desbloqueie listas ilimitadas e divisão em 2 mercados
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de planos"
            className={`px-2.5 py-1 rounded-lg border text-xs font-semibold ${theme.presetBtn}`}
          >
            Fechar
          </button>
        </div>

        {blockMessage && (
          <div className="rounded-xl border border-[#F59E0B] bg-[#FEF3C7] text-[#92400E] px-3.5 py-2.5 text-xs font-medium">
            {blockMessage}
          </div>
        )}

        {shownSavings > 0 && (
          <div className={`rounded-xl p-3 text-xs ${theme.winnerCard}`}>
            <div className={`font-bold ${theme.winnerTitle}`}>
              Você já identificou {brl(shownSavings)} em economia com o Cestavoa
            </div>
            <div className={theme.winnerSub}>
              O plano Pro custa menos que 1 compra bem comparada no mês.
            </div>
          </div>
        )}

        <div className={`rounded-xl border px-3.5 py-2.5 text-xs ${theme.border} ${theme.textSecondary}`}>
          <strong>Regra do plano gratuito:</strong> você pode adicionar até{' '}
          <strong>10 itens</strong> por lista e fazer até <strong>2 comparações por mês</strong>.
        </div>

        {!accountStatus.trialUsed && !accountStatus.hasFullAccess && (
          <form
            onSubmit={handleActivateTrial}
            className={`rounded-xl border p-3.5 space-y-2.5 ${theme.border}`}
          >
            <div className="font-bold text-sm">1. Ative 7 dias grátis com acesso total</div>
            <p className={`text-xs ${theme.textMuted}`}>
              Teste listas com quantos itens quiser e divisão em 2 mercados sem pagar nada agora.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="seu@email.com"
                className={`flex-1 rounded-xl border px-3 py-2 text-xs ${theme.inputBg}`}
              />
              <button
                type="submit"
                disabled={submitting}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition disabled:opacity-60 ${theme.winnerButton}`}
              >
                {submitting ? 'Ativando...' : 'Ativar 7 dias grátis →'}
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2 ${theme.border}`}>
            <div>
              <div className="text-xs font-bold uppercase opacity-75">Assinatura Pro</div>
              <div className="text-lg font-extrabold mt-0.5">R$ 9,90/mês</div>
              <div className={`text-xs ${theme.textMuted}`}>ou R$ 79/ano (33% de desconto)</div>
              <ul className={`text-xs mt-2 space-y-1 ${theme.textSecondary}`}>
                <li>• Itens e comparações ilimitadas</li>
                <li>• Divisão inteligente em 2 mercados</li>
                <li>• Garantia: se não economizar R$ 9,90 no mês, devolvemos</li>
              </ul>
            </div>
            <div className="flex flex-col gap-1.5 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handlePlanIntent('pro_monthly')}
                className={`w-full py-2 rounded-xl text-xs font-bold transition disabled:opacity-60 ${theme.ctaPrimary}`}
              >
                Assinar Pro R$ 9,90/mês
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handlePlanIntent('pro_yearly')}
                className={`w-full py-1.5 rounded-xl border text-xs font-semibold transition disabled:opacity-60 ${theme.presetBtn}`}
              >
                Plano Anual R$ 79/ano
              </button>
            </div>
          </div>

          <div className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2 ${theme.border}`}>
            <div>
              <div className="text-xs font-bold uppercase opacity-75">Compra avulsa</div>
              <div className="text-lg font-extrabold mt-0.5">R$ 2,90 no Pix</div>
              <div className={`text-xs ${theme.textMuted}`}>Sem assinatura mensal</div>
              <ul className={`text-xs mt-2 space-y-1 ${theme.textSecondary}`}>
                <li>• Libera 1 compra completa acima de 10 itens</li>
                <li>• Inclui divisão em 2 mercados e troca de marcas por 24h</li>
                <li>• Pague só quando fizer compra grande</li>
              </ul>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handlePlanIntent('pix_single')}
              className={`w-full py-2 rounded-xl border text-xs font-bold transition disabled:opacity-60 ${theme.presetBtn}`}
            >
              Liberar compra por R$ 2,90 (Pix)
            </button>
          </div>
        </div>

        {errorMsg && <p className="text-xs font-medium text-[#DC2626]">{errorMsg}</p>}
        {feedbackMsg && (
          <div className="rounded-xl bg-[#DCFCE7] text-[#166534] px-3.5 py-2.5 text-xs font-semibold">
            {feedbackMsg}
          </div>
        )}
      </div>
    </div>
  );
}
