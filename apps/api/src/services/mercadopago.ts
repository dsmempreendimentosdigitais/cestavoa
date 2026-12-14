import { createHmac, timingSafeEqual } from 'node:crypto';

export type PaymentPlanChoice = 'pro_monthly' | 'pro_yearly' | 'pix_single';

export interface PaymentPlanInfo {
  id: PaymentPlanChoice;
  title: string;
  amountCents: number;
  durationDays?: number;
  durationHours?: number;
  maxInstallments: number;
  billingLabel: string;
  badge?: string;
}

export const PAYMENT_PLANS: Record<PaymentPlanChoice, PaymentPlanInfo> = {
  pro_monthly: {
    id: 'pro_monthly',
    title: 'Cestavoa Pro Mensal',
    amountCents: 990,
    durationDays: 30,
    maxInstallments: 1,
    billingLabel: '30 dias de acesso ilimitado',
    badge: 'Mais escolhido',
  },
  pro_yearly: {
    id: 'pro_yearly',
    title: 'Cestavoa Pro Anual',
    amountCents: 7900,
    durationDays: 365,
    maxInstallments: 6,
    billingLabel: '12 meses de acesso ilimitado (33% OFF)',
    badge: 'Economia anual',
  },
  pix_single: {
    id: 'pix_single',
    title: 'Cestavoa Compra Avulsa (24h)',
    amountCents: 290,
    durationHours: 24,
    maxInstallments: 1,
    billingLabel: 'Libera listas ilimitadas e divisão em 2 mercados por 24h',
  },
};

export interface MpPaymentInput {
  externalReference: string;
  amountCents: number;
  description: string;
  payerEmail: string;
  paymentMethodId: string;
  token?: string;
  installments?: number;
  issuerId?: string;
  payerIdentification?: { type?: string; number?: string };
  payerFirstName?: string;
  payerLastName?: string;
  notificationUrl?: string;
}

export interface MpPaymentResult {
  mpPaymentId: string;
  status: string;
  statusDetail: string | null;
  paymentMethodId: string | null;
  externalReference: string | null;
  amountCents: number;
  qrCode: string | null;
  qrCodeBase64: string | null;
  ticketUrl: string | null;
}

export interface MercadoPagoGateway {
  isConfigured(): boolean;
  hasAccessToken(): boolean;
  getPublicKey(): string | null;
  createPayment(input: MpPaymentInput): Promise<MpPaymentResult>;
  getPayment(mpPaymentId: string): Promise<MpPaymentResult>;
}

interface RawMpPaymentResponse {
  id?: number | string;
  status?: string;
  status_detail?: string;
  payment_method_id?: string;
  external_reference?: string;
  transaction_amount?: number;
  message?: string;
  error?: string;
  cause?: Array<{ description?: string; code?: string | number }>;
  point_of_interaction?: {
    transaction_data?: {
      qr_code?: string;
      qr_code_base64?: string;
      ticket_url?: string;
    };
  };
  transaction_details?: {
    external_resource_url?: string;
  };
}

function mapRawMpResponse(raw: RawMpPaymentResponse, fallbackAmountCents = 0): MpPaymentResult {
  const txData = raw.point_of_interaction?.transaction_data;
  const ticketUrl =
    txData?.ticket_url ?? raw.transaction_details?.external_resource_url ?? null;

  return {
    mpPaymentId: String(raw.id ?? ''),
    status: String(raw.status ?? 'pending').toLowerCase(),
    statusDetail: raw.status_detail ?? null,
    paymentMethodId: raw.payment_method_id ?? null,
    externalReference: raw.external_reference ?? null,
    amountCents:
      typeof raw.transaction_amount === 'number'
        ? Math.round(raw.transaction_amount * 100)
        : fallbackAmountCents,
    qrCode: txData?.qr_code ?? null,
    qrCodeBase64: txData?.qr_code_base64 ?? null,
    ticketUrl,
  };
}

function formatMpExpiration(minutesAhead: number): string {
  const dt = new Date(Date.now() + minutesAhead * 60 * 1000);
  // Formato ISO-8601 com .000-00:00 aceito pela API v1/payments do Mercado Pago
  return dt.toISOString().replace('Z', '-00:00');
}

export function createMercadoPagoGateway(
  options: {
    accessToken?: string;
    publicKey?: string;
    fetchFn?: typeof fetch;
  } = {}
): MercadoPagoGateway {
  const accessToken = (options.accessToken ?? process.env.MP_ACCESS_TOKEN ?? '').trim();
  const publicKey = (options.publicKey ?? process.env.MP_PUBLIC_KEY ?? '').trim();
  const fetchFn = options.fetchFn ?? fetch;

  return {
    isConfigured() {
      return accessToken.length > 0 && publicKey.length > 0;
    },
    hasAccessToken() {
      return accessToken.length > 0;
    },
    getPublicKey() {
      return publicKey.length > 0 ? publicKey : null;
    },
    async createPayment(input) {
      if (!accessToken) {
        throw new Error('MP_ACCESS_TOKEN não configurado no servidor.');
      }

      const method = (input.paymentMethodId || 'pix').trim().toLowerCase();
      const payer: Record<string, unknown> = {
        email: input.payerEmail,
      };
      if (input.payerFirstName) payer.first_name = input.payerFirstName;
      if (input.payerLastName) payer.last_name = input.payerLastName;
      if (input.payerIdentification?.number) {
        payer.identification = {
          type: input.payerIdentification.type ?? 'CPF',
          number: input.payerIdentification.number.replace(/\D/g, ''),
        };
      }

      const payload: Record<string, unknown> = {
        transaction_amount: Number((input.amountCents / 100).toFixed(2)),
        description: input.description,
        payment_method_id: method,
        external_reference: input.externalReference,
        statement_descriptor: 'CESTAVOA',
        payer,
      };

      if (input.notificationUrl) {
        payload.notification_url = input.notificationUrl;
      }

      if (input.token) {
        payload.token = input.token;
        payload.installments = Math.max(1, Number(input.installments ?? 1));
        if (input.issuerId) {
          payload.issuer_id = Number(input.issuerId) || input.issuerId;
        }
      } else if (method === 'pix') {
        payload.date_of_expiration = formatMpExpiration(30);
      }

      const res = await fetchFn('https://api.mercadopago.com/v1/payments', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Idempotency-Key': input.externalReference,
        },
        body: JSON.stringify(payload),
      });

      const raw = (await res.json().catch(() => ({}))) as RawMpPaymentResponse;
      if (!res.ok) {
        const causeDesc = raw.cause?.[0]?.description;
        throw new Error(
          causeDesc ?? raw.message ?? `Mercado Pago retornou HTTP ${res.status}`
        );
      }

      return mapRawMpResponse(raw, input.amountCents);
    },
    async getPayment(mpPaymentId) {
      if (!accessToken) {
        throw new Error('MP_ACCESS_TOKEN não configurado no servidor.');
      }

      const res = await fetchFn(
        `https://api.mercadopago.com/v1/payments/${encodeURIComponent(mpPaymentId)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );

      const raw = (await res.json().catch(() => ({}))) as RawMpPaymentResponse;
      if (!res.ok) {
        throw new Error(raw.message ?? `Mercado Pago retornou HTTP ${res.status}`);
      }

      return mapRawMpResponse(raw);
    },
  };
}

export function verifyMercadoPagoWebhookSignature(params: {
  xSignature: string;
  xRequestId: string;
  dataId: string;
  secret: string;
}): boolean {
  const { xSignature, xRequestId, dataId, secret } = params;
  if (!xSignature || !dataId || !secret) return false;

  let ts = '';
  let v1 = '';
  for (const part of xSignature.split(',')) {
    const [k, v] = part.split('=');
    const key = k?.trim();
    const val = v?.trim();
    if (key === 'ts' && val) ts = val;
    if (key === 'v1' && val) v1 = val;
  }

  if (!ts || !v1) return false;

  const manifest = `id:${dataId.toLowerCase()};request-id:${xRequestId};ts:${ts};`;
  const expected = createHmac('sha256', secret).update(manifest).digest('hex');

  const expectedBuf = Buffer.from(expected, 'hex');
  const receivedBuf = Buffer.from(v1.toLowerCase(), 'hex');
  if (expectedBuf.length === 0 || expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, receivedBuf);
}

export function translateMpStatusDetail(statusDetail?: string | null): string {
  switch (statusDetail) {
    case 'cc_rejected_insufficient_amount':
      return 'Saldo ou limite insuficiente no cartão. Tente outro cartão ou pague via Pix.';
    case 'cc_rejected_bad_filled_security_code':
      return 'Código de segurança (CVV) do cartão inválido. Confira e tente novamente.';
    case 'cc_rejected_bad_filled_date':
      return 'Data de validade do cartão inválida. Confira e tente novamente.';
    case 'cc_rejected_bad_filled_card_number':
      return 'Número do cartão inválido. Confira os dígitos e tente novamente.';
    case 'cc_rejected_bad_filled_other':
      return 'Algum dado do cartão está incorreto. Revise os campos e tente novamente.';
    case 'cc_rejected_call_for_authorize':
      return 'O banco emissor pediu autorização para esta compra. Libere no app do banco ou use Pix.';
    case 'cc_rejected_card_disabled':
      return 'Este cartão está bloqueado para compras online. Ative no app do banco ou use Pix.';
    case 'cc_rejected_high_risk':
      return 'Pagamento recusado por segurança antifraude. Tente outro cartão ou conclua via Pix.';
    case 'cc_rejected_duplicated_payment':
      return 'Pagamento duplicado detectado pelo banco. Verifique se o acesso já foi liberado.';
    case 'cc_rejected_other_reason':
    default:
      return 'Não foi possível aprovar o pagamento com este meio. Tente outro cartão ou pague via Pix instantâneo.';
  }
}
