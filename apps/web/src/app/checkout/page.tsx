'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { trackInitiateCheckout, trackPurchase } from '../../lib/analytics';

type PlanChoice = 'pro_monthly' | 'pro_yearly' | 'pix_single';

interface PaymentPlanInfo {
  id: PlanChoice;
  title: string;
  amountCents: number;
  durationDays?: number;
  durationHours?: number;
  maxInstallments: number;
  billingLabel: string;
  badge?: string;
}

interface PaymentConfigResponse {
  configured: boolean;
  hasAccessToken: boolean;
  publicKey: string | null;
  plans: PaymentPlanInfo[];
}

interface PendingPixState {
  paymentId: string;
  mpPaymentId?: string;
  qrCode: string | null;
  qrCodeBase64: string | null;
  ticketUrl: string | null;
  paymentMethod: string | null;
}

interface ApprovedState {
  paymentId: string;
  planTitle: string;
  amountCents: number;
  email: string;
  paymentMethod: string | null;
}

interface MpBrickController {
  unmount?: () => Promise<void> | void;
}

declare global {
  interface Window {
    MercadoPago?: new (
      publicKey: string,
      options?: { locale?: string }
    ) => {
      bricks: () => {
        create: (
          brickName: 'payment',
          containerId: string,
          settings: Record<string, unknown>
        ) => Promise<MpBrickController>;
      };
    };
  }
}

const DEFAULT_PLANS: PaymentPlanInfo[] = [
  {
    id: 'pro_monthly',
    title: 'Cestavoa Pro Mensal',
    amountCents: 990,
    durationDays: 30,
    maxInstallments: 1,
    billingLabel: '30 dias de acesso ilimitado',
    badge: 'Mais escolhido',
  },
  {
    id: 'pro_yearly',
    title: 'Cestavoa Pro Anual',
    amountCents: 7900,
    durationDays: 365,
    maxInstallments: 6,
    billingLabel: '12 meses de acesso ilimitado (33% OFF)',
    badge: 'Economia anual',
  },
  {
    id: 'pix_single',
    title: 'Cestavoa Compra Avulsa (24h)',
    amountCents: 290,
    durationHours: 24,
    maxInstallments: 1,
    billingLabel: 'Libera listas ilimitadas e divisão em 2 mercados por 24h',
  },
];

function brl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function isValidPlan(raw: string | null): raw is PlanChoice {
  return raw === 'pro_monthly' || raw === 'pro_yearly' || raw === 'pix_single';
}

function CheckoutContent() {
  const searchParams = useSearchParams();
  const initialPlanParam = searchParams.get('plan');
  const initialEmailParam = searchParams.get('email');

  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

  const [selectedPlanId, setSelectedPlanId] = useState<PlanChoice>(
    isValidPlan(initialPlanParam) ? initialPlanParam : 'pro_monthly'
  );
  const [config, setConfig] = useState<PaymentConfigResponse | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [email, setEmail] = useState('');
  const [clientId, setClientId] = useState('web-checkout');
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [mpSdkReady, setMpSdkReady] = useState(false);
  const [brickLoading, setBrickLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingPix, setPendingPix] = useState<PendingPixState | null>(null);
  const [pendingBoleto, setPendingBoleto] = useState<PendingPixState | null>(null);
  const [approvedState, setApprovedState] = useState<ApprovedState | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);

  const emailRef = useRef(email);
  const clientIdRef = useRef(clientId);
  const sessionTokenRef = useRef(sessionToken);
  const brickControllerRef = useRef<MpBrickController | null>(null);
  const checkoutTrackedRef = useRef(false);

  useEffect(() => {
    emailRef.current = email;
  }, [email]);

  useEffect(() => {
    clientIdRef.current = clientId;
  }, [clientId]);

  useEffect(() => {
    sessionTokenRef.current = sessionToken;
  }, [sessionToken]);

  useEffect(() => {
    if (isValidPlan(initialPlanParam)) {
      setSelectedPlanId(initialPlanParam);
    }
  }, [initialPlanParam]);

  useEffect(() => {
    const storedEmail = window.localStorage.getItem('cestavoa_email');
    const storedCid = window.localStorage.getItem('cestavoa_client_id');
    const storedToken = window.localStorage.getItem('cestavoa_session_token');
    if (storedCid) setClientId(storedCid);
    if (storedToken) setSessionToken(storedToken);
    if (storedEmail) {
      setEmail(storedEmail);
    } else if (initialEmailParam) {
      setEmail(initialEmailParam);
    }
  }, [initialEmailParam]);

  useEffect(() => {
    let active = true;
    setLoadingConfig(true);
    fetch(`${apiBase}/v1/payments/config`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: PaymentConfigResponse | null) => {
        if (active && data) {
          setConfig(data);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingConfig(false);
      });
    return () => {
      active = false;
    };
  }, [apiBase]);

  // Carrega o SDK JS v2 oficial do Mercado Pago sob demanda
  useEffect(() => {
    if (!config?.configured || !config.publicKey) return;
    if (typeof window !== 'undefined' && window.MercadoPago) {
      setMpSdkReady(true);
      return;
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-mp-sdk="v2"]'
    );
    if (existingScript) {
      const onLoad = () => setMpSdkReady(true);
      existingScript.addEventListener('load', onLoad);
      return () => existingScript.removeEventListener('load', onLoad);
    }

    const script = document.createElement('script');
    script.src = 'https://sdk.mercadopago.com/js/v2';
    script.async = true;
    script.dataset.mpSdk = 'v2';
    script.onload = () => setMpSdkReady(true);
    script.onerror = () =>
      setErrorMsg('Não foi possível carregar o módulo seguro do Mercado Pago. Recarregue a página.');
    document.head.appendChild(script);
  }, [config?.configured, config?.publicKey]);

  const plans = config?.plans?.length ? config.plans : DEFAULT_PLANS;
  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === selectedPlanId) ?? plans[0],
    [plans, selectedPlanId]
  );

  useEffect(() => {
    if (checkoutTrackedRef.current) return;
    checkoutTrackedRef.current = true;
    trackInitiateCheckout({
      planChoice: selectedPlan.id,
      amountCents: selectedPlan.amountCents,
    });
  }, [selectedPlan.id, selectedPlan.amountCents]);

  const handlePaymentSuccess = useCallback(
    (payload: {
      paymentId: string;
      paymentMethod?: string | null;
      accountStatus?: Record<string, unknown> | null;
      payerEmail: string;
    }) => {
      if (payload.accountStatus) {
        try {
          window.localStorage.setItem(
            'cestavoa_account_status',
            JSON.stringify(payload.accountStatus)
          );
        } catch {
          // ignora erro de quota
        }
      }
      if (payload.payerEmail) {
        window.localStorage.setItem('cestavoa_email', payload.payerEmail);
      }
      trackPurchase({
        paymentId: payload.paymentId,
        planChoice: selectedPlan.id,
        amountCents: selectedPlan.amountCents,
        paymentMethod: payload.paymentMethod ?? null,
      });
      setPendingPix(null);
      setPendingBoleto(null);
      setApprovedState({
        paymentId: payload.paymentId,
        planTitle: selectedPlan.title,
        amountCents: selectedPlan.amountCents,
        email: payload.payerEmail,
        paymentMethod: payload.paymentMethod ?? null,
      });
    },
    [selectedPlan.amountCents, selectedPlan.id, selectedPlan.title]
  );

  // Monta e gerencia o ciclo de vida do Payment Brick do Mercado Pago
  useEffect(() => {
    if (
      !mpSdkReady ||
      !config?.configured ||
      !config.publicKey ||
      !window.MercadoPago ||
      pendingPix ||
      pendingBoleto ||
      approvedState
    ) {
      return;
    }

    let cancelled = false;
    setBrickLoading(true);
    setErrorMsg(null);

    async function mountBrick() {
      if (brickControllerRef.current?.unmount) {
        try {
          await brickControllerRef.current.unmount();
        } catch {
          // ignora se já desmontado
        }
        brickControllerRef.current = null;
      }

      const container = document.getElementById('cestavoa-mp-payment-brick');
      if (container) container.innerHTML = '';

      if (cancelled || !window.MercadoPago || !config?.publicKey) return;

      const mp = new window.MercadoPago(config.publicKey, { locale: 'pt-BR' });
      const bricksBuilder = mp.bricks();
      const initialEmail = emailRef.current.trim().toLowerCase();

      const settings: Record<string, unknown> = {
        initialization: {
          amount: Number((selectedPlan.amountCents / 100).toFixed(2)),
          ...(initialEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(initialEmail)
            ? { payer: { email: initialEmail } }
            : {}),
        },
        customization: {
          visual: {
            style: {
              theme: 'default',
            },
          },
          paymentMethods: {
            creditCard: 'all',
            debitCard: 'all',
            bankTransfer: 'all',
            ticket: 'all',
            maxInstallments: selectedPlan.maxInstallments,
          },
        },
        callbacks: {
          onReady: () => {
            if (!cancelled) setBrickLoading(false);
          },
          onError: (err: unknown) => {
            if (cancelled) return;
            setBrickLoading(false);
            const msg =
              err && typeof err === 'object' && 'message' in err
                ? String((err as { message?: string }).message)
                : '';
            if (msg) {
              setErrorMsg(`Atenção no formulário de pagamento: ${msg}`);
            }
          },
          onSubmit: async ({ formData }: { formData: Record<string, unknown> }) => {
            setErrorMsg(null);
            const typedEmail = emailRef.current.trim().toLowerCase();
            const brickPayerEmail =
              formData?.payer &&
              typeof formData.payer === 'object' &&
              'email' in formData.payer
                ? String((formData.payer as { email?: string }).email ?? '')
                    .trim()
                    .toLowerCase()
                : '';
            const effectiveEmail = typedEmail || brickPayerEmail;

            if (!effectiveEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(effectiveEmail)) {
              setErrorMsg(
                'Informe um e-mail válido no passo 1 acima para vincular seu plano.'
              );
              throw new Error('E-mail obrigatório');
            }

            const res = await fetch(`${apiBase}/v1/payments/process`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-cestavoa-client': clientIdRef.current,
                ...(sessionTokenRef.current
                  ? { 'x-cestavoa-session': sessionTokenRef.current }
                  : {}),
                'x-cestavoa-email': effectiveEmail,
              },
              body: JSON.stringify({
                planChoice: selectedPlan.id,
                email: effectiveEmail,
                formData,
              }),
            });

            const data = (await res.json().catch(() => ({}))) as {
              ok?: boolean;
              paymentId?: string;
              mpPaymentId?: string;
              status?: string;
              paymentMethod?: string;
              qrCode?: string | null;
              qrCodeBase64?: string | null;
              ticketUrl?: string | null;
              accountStatus?: Record<string, unknown> | null;
              error?: string;
            };

            if (!res.ok || !data.ok || !data.paymentId) {
              const msg =
                data.error ?? 'Não foi possível concluir o pagamento. Confira os dados e tente novamente.';
              setErrorMsg(msg);
              throw new Error(msg);
            }

            if (data.status === 'approved') {
              handlePaymentSuccess({
                paymentId: data.paymentId,
                paymentMethod: data.paymentMethod,
                accountStatus: data.accountStatus,
                payerEmail: effectiveEmail,
              });
              return;
            }

            if (data.qrCode || data.qrCodeBase64) {
              setPendingPix({
                paymentId: data.paymentId,
                mpPaymentId: data.mpPaymentId,
                qrCode: data.qrCode ?? null,
                qrCodeBase64: data.qrCodeBase64 ?? null,
                ticketUrl: data.ticketUrl ?? null,
                paymentMethod: data.paymentMethod ?? 'pix',
              });
              return;
            }

            if (data.ticketUrl) {
              setPendingBoleto({
                paymentId: data.paymentId,
                mpPaymentId: data.mpPaymentId,
                qrCode: null,
                qrCodeBase64: null,
                ticketUrl: data.ticketUrl,
                paymentMethod: data.paymentMethod ?? 'bolbradesco',
              });
              return;
            }

            setPendingBoleto({
              paymentId: data.paymentId,
              mpPaymentId: data.mpPaymentId,
              qrCode: null,
              qrCodeBase64: null,
              ticketUrl: null,
              paymentMethod: data.paymentMethod ?? null,
            });
          },
        },
      };

      const controller = await bricksBuilder.create(
        'payment',
        'cestavoa-mp-payment-brick',
        settings
      );
      if (cancelled) {
        if (controller?.unmount) await controller.unmount();
        return;
      }
      brickControllerRef.current = controller;
    }

    void mountBrick();

    return () => {
      cancelled = true;
      if (brickControllerRef.current?.unmount) {
        void brickControllerRef.current.unmount();
        brickControllerRef.current = null;
      }
    };
  }, [
    apiBase,
    approvedState,
    config?.configured,
    config?.publicKey,
    handlePaymentSuccess,
    mpSdkReady,
    pendingBoleto,
    pendingPix,
    selectedPlan.amountCents,
    selectedPlan.id,
    selectedPlan.maxInstallments,
  ]);

  const checkPendingStatus = useCallback(
    async (paymentId: string) => {
      setCheckingStatus(true);
      try {
        const res = await fetch(`${apiBase}/v1/payments/${paymentId}/status`);
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          payment?: {
            id: string;
            email: string;
            status: string;
            paymentMethod?: string | null;
          };
          accountStatus?: Record<string, unknown> | null;
        };
        if (res.ok && data.payment?.status === 'approved') {
          handlePaymentSuccess({
            paymentId: data.payment.id,
            paymentMethod: data.payment.paymentMethod,
            accountStatus: data.accountStatus,
            payerEmail: data.payment.email,
          });
        }
      } catch {
        // aguarda próxima verificação
      } finally {
        setCheckingStatus(false);
      }
    },
    [apiBase, handlePaymentSuccess]
  );

  // Polling automático a cada 4s enquanto o Pix/Boleto estiver aguardando pagamento
  useEffect(() => {
    const activePendingId = pendingPix?.paymentId ?? pendingBoleto?.paymentId;
    if (!activePendingId || approvedState) return;

    const interval = window.setInterval(() => {
      void checkPendingStatus(activePendingId);
    }, 4000);
    return () => window.clearInterval(interval);
  }, [approvedState, checkPendingStatus, pendingBoleto?.paymentId, pendingPix?.paymentId]);

  const yearlyDiscountCents =
    selectedPlan.id === 'pro_yearly' ? 990 * 12 - selectedPlan.amountCents : 0;

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#1C1917]">
      {/* Header limpo estilo Shopify */}
      <header className="bg-[#FFFDF9] border-b border-[#E7E2D8]">
        <div className="max-w-5xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <a href="/" className="flex items-center gap-2.5 group">
              <img
                src="/logo-mark.png"
                alt="Cesta Voa"
                width={40}
                height={40}
                className="w-10 h-10 object-contain shrink-0"
              />
              <div>
                <div className="font-extrabold text-base leading-tight text-[#14532D] group-hover:underline">
                  cestavoa
                </div>
                <div className="text-[11px] text-[#78716C]">
                  ← Voltar para comparar preços
                </div>
              </div>
            </a>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#ECFDF5] border border-[#BBF7D0] text-[#14532D] text-xs font-bold">
            <span aria-hidden="true">🔒</span>
            <span>Checkout Seguro • Mercado Pago</span>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 sm:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Coluna Esquerda: Conta + Pagamento */}
          <div className="lg:col-span-7 space-y-5">
            {approvedState ? (
              <div className="bg-[#FFFDF9] border-2 border-[#15803D] rounded-2xl p-6 space-y-4 shadow-sm">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#DCFCE7] text-[#15803D] text-2xl font-bold">
                  ✓
                </div>
                <div>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-[#14532D]">
                    Pagamento confirmado! Seu acesso já está ativo
                  </h1>
                  <p className="text-sm text-[#44403C] mt-1">
                    Liberamos o plano <strong>{approvedState.planTitle}</strong> para a conta{' '}
                    <strong>{approvedState.email}</strong>.
                  </p>
                </div>

                <div className="rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] p-4 text-xs text-[#14532D] space-y-1">
                  <div>
                    <strong>Valor pago:</strong> {brl(approvedState.amountCents)}
                  </div>
                  {approvedState.paymentMethod && (
                    <div>
                      <strong>Meio de pagamento:</strong>{' '}
                      {approvedState.paymentMethod.toUpperCase()}
                    </div>
                  )}
                  <div>
                    <strong>Benefícios liberados:</strong> listas acima de 10 itens, comparações
                    ilimitadas, troca de marca e divisão em 2 mercados.
                  </div>
                </div>

                <a
                  href="/"
                  className="inline-flex items-center justify-center w-full sm:w-auto px-5 py-3 rounded-xl text-sm font-bold bg-[#15803D] hover:bg-[#166534] text-white transition"
                >
                  Voltar e comparar minhas compras →
                </a>
              </div>
            ) : pendingPix ? (
              <div className="bg-[#FFFDF9] border border-[#E7E2D8] rounded-2xl p-6 space-y-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#DCFCE7] text-[#166534]">
                      Pix gerado • Aguardando pagamento
                    </span>
                    <h1 className="text-xl font-extrabold mt-1 text-[#14532D]">
                      Pague {brl(selectedPlan.amountCents)} com Pix para liberar na hora
                    </h1>
                  </div>
                </div>

                <p className="text-xs text-[#57534E]">
                  Abra o aplicativo do seu banco, escaneie o QR Code ou copie o código Pix abaixo.
                  A confirmação é automática em poucos segundos.
                </p>

                {pendingPix.qrCodeBase64 && (
                  <div className="flex justify-center py-2">
                    <img
                      src={`data:image/png;base64,${pendingPix.qrCodeBase64}`}
                      alt="QR Code Pix Cestavoa"
                      className="w-52 h-52 rounded-xl border border-[#E7E2D8] p-2 bg-white"
                    />
                  </div>
                )}

                {pendingPix.qrCode && (
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-[#57534E]">
                      Pix Copia e Cola
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        readOnly
                        value={pendingPix.qrCode}
                        className="flex-1 rounded-xl border border-[#D6D3CD] bg-[#FAF8F4] px-3 py-2 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!pendingPix.qrCode) return;
                          void navigator.clipboard.writeText(pendingPix.qrCode);
                          setCopiedPix(true);
                          window.setTimeout(() => setCopiedPix(false), 3000);
                        }}
                        className="px-4 py-2 rounded-xl text-xs font-bold bg-[#15803D] hover:bg-[#166534] text-white transition cursor-pointer shrink-0"
                      >
                        {copiedPix ? 'Código copiado ✓' : 'Copiar código Pix'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFEAE0]">
                  <button
                    type="button"
                    disabled={checkingStatus}
                    onClick={() => void checkPendingStatus(pendingPix.paymentId)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-[#EA580C] hover:bg-[#C2410C] text-white transition disabled:opacity-60 cursor-pointer"
                  >
                    {checkingStatus ? 'Verificando...' : 'Já paguei — verificar agora'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setPendingPix(null)}
                    className="text-xs underline text-[#78716C] cursor-pointer"
                  >
                    Escolher outra forma de pagamento
                  </button>
                </div>
              </div>
            ) : pendingBoleto ? (
              <div className="bg-[#FFFDF9] border border-[#E7E2D8] rounded-2xl p-6 space-y-4 shadow-sm">
                <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FEF3C7] text-[#92400E]">
                  Pagamento em processamento
                </span>
                <h1 className="text-xl font-extrabold text-[#14532D]">
                  Conclua seu pagamento para liberar o acesso
                </h1>
                <p className="text-xs text-[#57534E]">
                  Assim que o banco compensar o boleto ou aprovar a análise, seu acesso é liberado
                  automaticamente no e-mail <strong>{email}</strong>.
                </p>

                {pendingBoleto.ticketUrl && (
                  <a
                    href={pendingBoleto.ticketUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-xs font-bold bg-[#15803D] text-white"
                  >
                    Abrir boleto / comprovante →
                  </a>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFEAE0]">
                  <button
                    type="button"
                    disabled={checkingStatus}
                    onClick={() => void checkPendingStatus(pendingBoleto.paymentId)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-[#EA580C] text-white cursor-pointer"
                  >
                    {checkingStatus ? 'Verificando...' : 'Verificar aprovação agora'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingBoleto(null)}
                    className="text-xs underline text-[#78716C] cursor-pointer"
                  >
                    Tentar outro meio de pagamento
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Passo 1: Conta / E-mail */}
                <div className="bg-[#FFFDF9] border border-[#E7E2D8] rounded-2xl p-5 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-extrabold text-[#14532D]">
                      1. Sua conta Cestavoa
                    </h2>
                    <span className="text-[11px] text-[#78716C]">Obrigatório</span>
                  </div>
                  <div>
                    <label
                      htmlFor="checkout-email"
                      className="block text-xs font-semibold text-[#57534E] mb-1"
                    >
                      E-mail para liberar seu acesso e receber o comprovante
                    </label>
                    <input
                      id="checkout-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="seu@email.com"
                      className="w-full rounded-xl border border-[#D6D3CD] bg-[#FAF8F4] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <p className="text-xs text-[#78716C]">
                    O acesso completo será vinculado automaticamente a este e-mail assim que o
                    Mercado Pago confirmar o pagamento.
                  </p>
                </div>

                {/* Passo 2: Pagamento Mercado Pago */}
                <div className="bg-[#FFFDF9] border border-[#E7E2D8] rounded-2xl p-5 space-y-4 shadow-sm">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-extrabold text-[#14532D]">
                        2. Pagamento
                      </h2>
                      <span className="text-[11px] font-semibold text-[#15803D]">
                        Ambiente criptografado Mercado Pago
                      </span>
                    </div>
                    <p className="text-xs text-[#78716C] mt-1">
                      Aceitamos Pix com aprovação imediata, cartões de crédito e débito (Visa,
                      Mastercard, Elo, Amex, Hipercard) e boleto.
                    </p>
                  </div>

                  {/* Bandeiras aceitas */}
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                    {['Pix', 'Visa', 'Mastercard', 'Elo', 'Amex', 'Hipercard', 'Boleto'].map(
                      (brand) => (
                        <span
                          key={brand}
                          className="px-2.5 py-1 rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] text-[#44403C]"
                        >
                          {brand}
                        </span>
                      )
                    )}
                  </div>

                  {errorMsg && (
                    <div className="rounded-xl border border-[#DC2626] bg-[#FEF2F2] text-[#991B1B] px-3.5 py-2.5 text-xs font-medium">
                      {errorMsg}
                    </div>
                  )}

                  {loadingConfig ? (
                    <div className="rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] p-6 text-center text-xs text-[#78716C]">
                      Carregando checkout seguro...
                    </div>
                  ) : config?.configured && config.publicKey ? (
                    <div className="space-y-2">
                      {brickLoading && (
                        <div className="rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] p-4 text-center text-xs text-[#78716C]">
                          Preparando opções de pagamento (Pix e Cartões)...
                        </div>
                      )}
                      <div id="cestavoa-mp-payment-brick" />
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#F59E0B] bg-[#FEF3C7] text-[#92400E] p-4 space-y-2 text-xs">
                      <div className="font-bold">
                        Chaves da API do Mercado Pago ainda não conectadas neste servidor
                      </div>
                      <p className="leading-relaxed">
                        Para ativar os pagamentos reais por Pix, Visa, Mastercard e Boleto aqui
                        nesta tela, adicione as variáveis <code>MP_ACCESS_TOKEN</code>,{' '}
                        <code>MP_PUBLIC_KEY</code> e <code>MP_WEBHOOK_SECRET</code> da sua conta
                        Mercado Pago no painel do Render.
                      </p>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Coluna Direita: Resumo do Pedido estilo Shopify */}
          <aside className="lg:col-span-5 lg:sticky lg:top-6 space-y-4">
            <div className="bg-[#F5F3EE] border border-[#E7E2D8] rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-extrabold text-[#14532D] uppercase tracking-wide">
                Resumo do pedido
              </h2>

              {/* Seletor interativo de planos */}
              <div className="space-y-2">
                {plans.map((p) => {
                  const selected = p.id === selectedPlan.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={Boolean(approvedState)}
                      onClick={() => {
                        setPendingPix(null);
                        setPendingBoleto(null);
                        setErrorMsg(null);
                        setSelectedPlanId(p.id);
                      }}
                      className={`w-full text-left rounded-xl border p-3 transition cursor-pointer disabled:opacity-60 ${
                        selected
                          ? 'border-2 border-[#15803D] bg-[#FFFDF9] shadow-sm'
                          : 'border-[#D6D3CD] bg-[#FAF8F4] hover:bg-[#FFFDF9]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-xs text-[#1C1917]">{p.title}</span>
                          {p.badge && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#DCFCE7] text-[#166534]">
                              {p.badge}
                            </span>
                          )}
                        </div>
                        <span className="font-extrabold text-sm tabular-nums text-[#14532D]">
                          {brl(p.amountCents)}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#78716C] mt-0.5">{p.billingLabel}</div>
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-[#E7E2D8] pt-3 space-y-1.5 text-xs text-[#44403C]">
                <div className="font-bold text-[#1C1917]">Incluído neste plano:</div>
                <div>✓ Listas completas acima de 10 itens sem bloqueio</div>
                <div>✓ Comparações ilimitadas entre Atacadão, Apoio e Super Nosso</div>
                <div>✓ Divisão inteligente da compra em 2 mercados</div>
                <div>✓ Troca e busca de marcas favoritas em cada loja</div>
              </div>

              <div className="border-t border-[#E7E2D8] pt-3 space-y-1.5 text-xs">
                <div className="flex justify-between text-[#57534E]">
                  <span>Subtotal</span>
                  <span className="tabular-nums">
                    {yearlyDiscountCents > 0
                      ? brl(selectedPlan.amountCents + yearlyDiscountCents)
                      : brl(selectedPlan.amountCents)}
                  </span>
                </div>
                {yearlyDiscountCents > 0 && (
                  <div className="flex justify-between text-[#15803D] font-semibold">
                    <span>Desconto plano anual (33%)</span>
                    <span className="tabular-nums">− {brl(yearlyDiscountCents)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-extrabold text-[#14532D] pt-1.5 border-t border-[#E7E2D8]">
                  <span>Total hoje</span>
                  <span className="tabular-nums">{brl(selectedPlan.amountCents)}</span>
                </div>
              </div>

              <div className="rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] p-3 text-xs text-[#14532D]">
                <strong>Garantia Cestavoa:</strong> se você não economizar pelo menos R$ 9,90 no
                mês comparando sua lista, devolvemos seu pagamento.
              </div>
            </div>

            <div className="text-center text-[11px] text-[#78716C] space-y-1">
              <div>Seus dados de cartão nunca trafegam pelo servidor do Cestavoa.</div>
              <div>Processamento criptografado diretamente via Mercado Pago Brasil.</div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF8F4] flex items-center justify-center text-sm text-[#57534E]">
          Carregando checkout seguro...
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}
