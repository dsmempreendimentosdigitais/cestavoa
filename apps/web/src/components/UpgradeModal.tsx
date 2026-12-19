'use client';

import { useEffect, useState } from 'react';
import { trackInitiateCheckout, trackLeadTrial } from '../lib/analytics';

export type PlanTier = 'trial' | 'free' | 'pro';
export type UpgradePlanChoice = 'pro_monthly' | 'pro_yearly' | 'pix_single';

export interface AccountStatus {
  accountId: string;
  email: string | null;
  authenticated: boolean;
  emailVerified?: boolean;
  marketingOptIn?: boolean;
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
  sessionToken: string | null;
  initialMode?: 'login' | 'trial' | 'plans';
  prefillEmail?: string | null;
  onAuthenticated: (
    status: AccountStatus,
    email: string,
    sessionToken: string,
    meta: { trialJustActivated: boolean; alreadyUsed: boolean }
  ) => void;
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
  sessionToken,
  initialMode = 'trial',
  prefillEmail = null,
  onAuthenticated,
}: UpgradeModalProps) {
  const [authTab, setAuthTab] = useState<'login' | 'trial'>(
    initialMode === 'login' ? 'login' : 'trial'
  );
  const [emailInput, setEmailInput] = useState(
    savedEmail ?? accountStatus.email ?? prefillEmail ?? ''
  );
  const [marketingOptIn, setMarketingOptIn] = useState(true);
  const [otpStep, setOtpStep] = useState<'email' | 'code'>('email');
  const [otpCode, setOtpCode] = useState('');
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [alreadyRegisteredNotice, setAlreadyRegisteredNotice] = useState<{
    email: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setAuthTab(initialMode === 'login' ? 'login' : 'trial');
    setOtpStep('email');
    setOtpCode('');
    setDevPreviewCode(null);
    setFeedbackMsg(null);
    setErrorMsg(null);
    setAlreadyRegisteredNotice(null);
    const nextEmail = savedEmail ?? accountStatus.email ?? prefillEmail ?? '';
    if (nextEmail) {
      setEmailInput(nextEmail);
    }
  }, [open, initialMode, savedEmail, accountStatus.email, prefillEmail]);

  if (!open) return null;

  const shownSavings = Math.max(currentSavingsCents, accountStatus.totalSavedCents);
  const showPaymentPlans =
    accountStatus.trialUsed || initialMode === 'plans' || accountStatus.authenticated;

  async function requestCodeForIntent(
    targetIntent: 'login' | 'trial',
    overrideEmail?: string
  ) {
    const cleanEmail = (overrideEmail ?? emailInput).trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Informe um e-mail válido para receber o código de 6 dígitos.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setFeedbackMsg(null);
    setDevPreviewCode(null);
    setAlreadyRegisteredNotice(null);

    try {
      const res = await fetch(`${apiBase}/v1/auth/request-code`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-cestavoa-client': clientId,
        },
        body: JSON.stringify({
          email: cleanEmail,
          marketingOptIn: targetIntent === 'trial' ? marketingOptIn : false,
          intent: targetIntent,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        alreadyRegistered?: boolean;
        trialAlreadyUsed?: boolean;
        delivery?: 'email' | 'dev_preview';
        devCode?: string;
        message?: string;
        error?: string;
      };
      if (res.status === 409 || data.code === 'ALREADY_REGISTERED') {
        setAlreadyRegisteredNotice({
          email: cleanEmail,
          message:
            data.error ??
            'Você já tem cadastro com este e-mail! Os 7 dias grátis só podem ser ativados uma vez por conta. Solicite o código para entrar novamente na sua conta.',
        });
        setOtpStep('email');
        return;
      }
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error ?? 'Não foi possível enviar o código agora.');
        return;
      }

      if (data.devCode) {
        setDevPreviewCode(data.devCode);
      }
      setAuthTab(targetIntent);
      setOtpStep('code');
      setOtpCode('');
      setFeedbackMsg(
        data.message ?? `Enviamos um código de 6 dígitos para ${cleanEmail}.`
      );
    } catch {
      setErrorMsg('Sem conexão com a API para enviar o código agora. Tente novamente em instantes.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRequestCode(e?: React.FormEvent) {
    e?.preventDefault();
    await requestCodeForIntent(authTab);
  }

  async function handleVerifyCode(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = emailInput.trim().toLowerCase();
    const cleanCode = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleanCode.length !== 6) {
      setErrorMsg('Digite os 6 dígitos enviados para o seu e-mail.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setFeedbackMsg(null);

    try {
      const res = await fetch(`${apiBase}/v1/auth/verify-code`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-cestavoa-client': clientId,
          ...(sessionToken ? { 'x-cestavoa-session': sessionToken } : {}),
        },
        body: JSON.stringify({
          email: cleanEmail,
          code: cleanCode,
          marketingOptIn,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        sessionToken?: string;
        status?: AccountStatus;
        trialJustActivated?: boolean;
        alreadyUsed?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.status || !data.sessionToken) {
        setErrorMsg(data.error ?? 'Código inválido ou expirado.');
        return;
      }

      const trialJustActivated = Boolean(data.trialJustActivated);
      const alreadyUsed = Boolean(data.alreadyUsed);

      trackLeadTrial({
        isNewTrial: trialJustActivated,
        method: 'email_otp',
      });

      onAuthenticated(data.status, cleanEmail, data.sessionToken, {
        trialJustActivated,
        alreadyUsed,
      });
      setOtpStep('email');
      setOtpCode('');
      setDevPreviewCode(null);

      if (trialJustActivated || data.status.hasFullAccess) {
        onClose();
      } else if (alreadyUsed) {
        setFeedbackMsg(
          'Login confirmado! Este e-mail já utilizou os 7 dias grátis anteriormente — escolha Pro ou Pix R$ 2,90 abaixo quando precisar.'
        );
      } else {
        onClose();
      }
    } catch {
      setErrorMsg('Sem conexão com a API para validar o código agora.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePlanIntent(planChoice: UpgradePlanChoice) {
    const planAmountsCents: Record<UpgradePlanChoice, number> = {
      pro_monthly: 990,
      pro_yearly: 7900,
      pix_single: 290,
    };
    trackInitiateCheckout({
      planChoice,
      amountCents: planAmountsCents[planChoice],
    });
    const cleanEmail = emailInput.trim().toLowerCase();
    setSubmitting(true);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      await fetch(`${apiBase}/v1/account/upgrade-intent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-cestavoa-client': clientId,
          ...(sessionToken ? { 'x-cestavoa-session': sessionToken } : {}),
          ...(cleanEmail ? { 'x-cestavoa-email': cleanEmail } : {}),
        },
        body: JSON.stringify({
          ...(cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
            ? { email: cleanEmail }
            : {}),
          planChoice,
          estimatedSavingsCents: shownSavings,
        }),
      }).catch(() => undefined);
    } finally {
      setSubmitting(false);
    }

    const params = new URLSearchParams({ plan: planChoice });
    if (cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      params.set('email', cleanEmail);
    }
    window.location.href = `/checkout/?${params.toString()}`;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Entrar e planos Cestavoa"
    >
      <div
        className={`w-full max-w-lg rounded-2xl border p-5 space-y-4 shadow-xl ${theme.border} ${theme.cardBg} ${theme.textPrimary}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <img
              src="/logo-mark.png"
              alt="Cesta Voa"
              width={36}
              height={36}
              className="w-9 h-9 rounded-lg bg-[#FFFDF9] p-0.5 object-contain shrink-0 mt-0.5"
            />
            <div>
              <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${theme.heroPill}`}>
                {!accountStatus.authenticated && !accountStatus.trialUsed && initialMode !== 'plans'
                  ? '7 dias grátis • Sem cartão de crédito'
                  : 'Conta & Planos Cestavoa'}
              </span>
              <h2 className="text-lg font-extrabold mt-1">
                {!accountStatus.authenticated && authTab === 'login'
                  ? 'Entre na sua conta Cestavoa'
                  : !accountStatus.trialUsed && initialMode !== 'plans'
                    ? 'Cadastre seu e-mail e ganhe 7 dias grátis com todos os recursos'
                    : 'Desbloqueie listas ilimitadas e divisão em 2 mercados'}
              </h2>
            </div>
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

        {!accountStatus.trialUsed && initialMode !== 'plans' ? (
          <div className={`rounded-xl border px-3.5 py-2.5 text-xs ${theme.border} ${theme.textSecondary}`}>
            <strong>Incluído nos 7 dias grátis:</strong> listas sem limite de itens • divisão automática em 2 mercados • 56 receitas bônus com lista pronta • <strong>sem cartão de crédito</strong>.
          </div>
        ) : (
          <div className={`rounded-xl border px-3.5 py-2.5 text-xs ${theme.border} ${theme.textSecondary}`}>
            <strong>Regra do plano gratuito:</strong> você pode adicionar até{' '}
            <strong>10 itens</strong> por lista e fazer até <strong>2 comparações por mês</strong>.
          </div>
        )}

        {!accountStatus.authenticated ? (
          <div className={`rounded-xl border p-3.5 space-y-3 ${theme.border}`}>
            <div
              className={`grid grid-cols-2 gap-1 rounded-xl border p-1 ${theme.border}`}
              role="tablist"
              aria-label="Escolha entre entrar na conta ou ativar 7 dias grátis"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'login'}
                onClick={() => {
                  setAuthTab('login');
                  setOtpStep('email');
                  setOtpCode('');
                  setErrorMsg(null);
                  setFeedbackMsg(null);
                  setAlreadyRegisteredNotice(null);
                  setDevPreviewCode(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  authTab === 'login' ? theme.winnerButton : theme.textSecondary
                }`}
              >
                Entrar na minha conta
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'trial'}
                onClick={() => {
                  setAuthTab('trial');
                  setOtpStep('email');
                  setOtpCode('');
                  setErrorMsg(null);
                  setFeedbackMsg(null);
                  setAlreadyRegisteredNotice(null);
                  setDevPreviewCode(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  authTab === 'trial' ? theme.winnerButton : theme.textSecondary
                }`}
              >
                Ativar 7 dias grátis
              </button>
            </div>

            {otpStep === 'email' ? (
              <form onSubmit={handleRequestCode} className="space-y-2.5">
                <div className="font-bold text-sm">
                  {authTab === 'login'
                    ? 'Entrar novamente na sua conta'
                    : 'Ativar 7 dias grátis com acesso total'}
                </div>
                <p className={`text-xs ${theme.textMuted}`}>
                  {authTab === 'login'
                    ? 'Informe o e-mail da sua conta para receber um código de 6 dígitos e entrar sem precisar de senha.'
                    : 'Válido 1 vez por conta para novos cadastros. Enviaremos um código de 6 dígitos para confirmar seu e-mail.'}
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => {
                      setEmailInput(e.target.value);
                      if (alreadyRegisteredNotice) setAlreadyRegisteredNotice(null);
                    }}
                    placeholder="seu@email.com"
                    className={`flex-1 rounded-xl border px-3 py-2 text-xs ${theme.inputBg}`}
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition disabled:opacity-60 cursor-pointer ${theme.winnerButton}`}
                  >
                    {submitting
                      ? 'Enviando...'
                      : authTab === 'login'
                        ? 'Solicitar código de login →'
                        : 'Enviar código e ativar 7 dias →'}
                  </button>
                </div>

                {alreadyRegisteredNotice && (
                  <div className="rounded-xl border border-[#F59E0B] bg-[#FEF3C7] text-[#92400E] p-3 space-y-2 text-xs">
                    <div className="font-bold">Você já tem cadastro no Cestavoa</div>
                    <p className="leading-relaxed">{alreadyRegisteredNotice.message}</p>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        const targetEmail = alreadyRegisteredNotice.email;
                        setAuthTab('login');
                        setEmailInput(targetEmail);
                        setAlreadyRegisteredNotice(null);
                        void requestCodeForIntent('login', targetEmail);
                      }}
                      className={`w-full sm:w-auto px-3.5 py-2 rounded-lg text-xs font-bold transition disabled:opacity-60 cursor-pointer ${theme.winnerButton}`}
                    >
                      Solicitar código para entrar novamente →
                    </button>
                  </div>
                )}

                {authTab === 'trial' && (
                  <label className={`flex items-start gap-2 text-xs cursor-pointer select-none ${theme.textSecondary}`}>
                    <input
                      type="checkbox"
                      checked={marketingOptIn}
                      onChange={(e) => setMarketingOptIn(e.target.checked)}
                      className="mt-0.5 rounded accent-[#15803D]"
                    />
                    <span>
                      Quero receber alertas de promoções e economia nos supermercados de BH por e-mail
                      (posso descadastrar em 1 clique).
                    </span>
                  </label>
                )}

                <div className={`text-xs pt-0.5 ${theme.textMuted}`}>
                  {authTab === 'login' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('trial');
                        setErrorMsg(null);
                        setFeedbackMsg(null);
                        setAlreadyRegisteredNotice(null);
                      }}
                      className="underline cursor-pointer"
                    >
                      Ainda não tem conta? Ativar 7 dias grátis
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('login');
                        setErrorMsg(null);
                        setFeedbackMsg(null);
                        setAlreadyRegisteredNotice(null);
                      }}
                      className="underline cursor-pointer"
                    >
                      Já tem cadastro? Entrar na minha conta
                    </button>
                  )}
                </div>
              </form>
            ) : (
              <form onSubmit={handleVerifyCode} className="space-y-2.5">
                <div className="font-bold text-sm">
                  {authTab === 'login'
                    ? `Digite o código de 6 dígitos para entrar em ${emailInput.trim().toLowerCase()}`
                    : `Digite o código de 6 dígitos para ativar os 7 dias em ${emailInput.trim().toLowerCase()}`}
                </div>
                {devPreviewCode && (
                  <div className="rounded-lg bg-[#FEF3C7] text-[#92400E] px-3 py-2 text-xs font-mono">
                    Modo local sem Resend: código de teste <strong>{devPreviewCode}</strong>
                  </div>
                )}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className={`flex-1 rounded-xl border px-3 py-2 text-sm font-mono tracking-widest text-center ${theme.inputBg}`}
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition disabled:opacity-60 cursor-pointer ${theme.winnerButton}`}
                  >
                    {submitting
                      ? 'Confirmando...'
                      : authTab === 'login'
                        ? 'Confirmar e entrar →'
                        : 'Confirmar e ativar 7 dias →'}
                  </button>
                </div>
                <div className={`flex items-center justify-between text-xs ${theme.textMuted}`}>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void requestCodeForIntent(authTab)}
                    className="underline cursor-pointer"
                  >
                    Reenviar código
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpStep('email');
                      setOtpCode('');
                      setErrorMsg(null);
                      setFeedbackMsg(null);
                      setAlreadyRegisteredNotice(null);
                    }}
                    className="underline cursor-pointer"
                  >
                    Trocar e-mail
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : (
          <div className="rounded-xl bg-[#ECFDF5] border border-[#15803D]/30 px-3.5 py-2.5 text-xs text-[#14532D]">
            Conectado como <strong>{accountStatus.email}</strong>
            {accountStatus.plan === 'trial'
              ? ` • 7 dias grátis ativos (${accountStatus.trialDaysRemaining} ${
                  accountStatus.trialDaysRemaining === 1 ? 'dia restante' : 'dias restantes'
                }).`
              : ''}
          </div>
        )}

        {showPaymentPlans && (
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
        )}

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
