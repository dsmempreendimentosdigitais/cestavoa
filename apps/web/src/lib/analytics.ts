'use client';

export interface UtmParams {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  capturedAt?: number;
}

const UTM_STORAGE_KEY = 'cestavoa_utm';
const UTM_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const META_PIXEL_ID = (process.env.NEXT_PUBLIC_META_PIXEL_ID ?? '').trim();
export const GA_MEASUREMENT_ID = (process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? '').trim();
export const GOOGLE_ADS_ID = (process.env.NEXT_PUBLIC_GOOGLE_ADS_ID ?? '').trim();
export const GOOGLE_ADS_LEAD_LABEL = (process.env.NEXT_PUBLIC_GOOGLE_ADS_LEAD_LABEL ?? '').trim();
export const GOOGLE_ADS_PURCHASE_LABEL = (
  process.env.NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_LABEL ?? ''
).trim();

type FbqFn = (...args: unknown[]) => void;
type GtagFn = (...args: unknown[]) => void;

function getFbq(): FbqFn | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { fbq?: FbqFn };
  return typeof w.fbq === 'function' ? w.fbq : null;
}

function getGtag(): GtagFn | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { gtag?: GtagFn };
  return typeof w.gtag === 'function' ? w.gtag : null;
}

function cleanParam(v: string | null): string | undefined {
  if (!v) return undefined;
  const trimmed = v.trim().slice(0, 120);
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Captura parâmetros UTM da URL atual e salva no localStorage com TTL de 30 dias. */
export function captureUtmFromUrl(): UtmParams | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const utmSource = cleanParam(params.get('utm_source'));
    const utmMedium = cleanParam(params.get('utm_medium'));
    const utmCampaign = cleanParam(params.get('utm_campaign'));
    const utmContent = cleanParam(params.get('utm_content'));
    const utmTerm = cleanParam(params.get('utm_term'));

    if (!utmSource && !utmMedium && !utmCampaign && !utmContent && !utmTerm) {
      return null;
    }

    const record: UtmParams = {
      utmSource,
      utmMedium,
      utmCampaign,
      utmContent,
      utmTerm,
      capturedAt: Date.now(),
    };
    window.localStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(record));
    return record;
  } catch {
    return null;
  }
}

/** Retorna UTMs salvos recentemente (até 30 dias) para atribuição no funil. */
export function getStoredUtm(): UtmParams | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(UTM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UtmParams;
    if (parsed.capturedAt && Date.now() - parsed.capturedAt > UTM_TTL_MS) {
      window.localStorage.removeItem(UTM_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function trackCompare(params: {
  itemCount: number;
  savingsCents: number;
  cheapestStore: string;
}) {
  const valueBrl = Math.round(Math.max(0, params.savingsCents)) / 100;
  try {
    const fbq = getFbq();
    if (fbq && META_PIXEL_ID) {
      fbq('track', 'ViewContent', {
        content_name: 'Comparacao Cestavoa BH',
        content_category: params.cheapestStore,
        num_items: params.itemCount,
        value: valueBrl,
        currency: 'BRL',
      });
    }
    const gtag = getGtag();
    if (gtag && (GA_MEASUREMENT_ID || GOOGLE_ADS_ID)) {
      gtag('event', 'compare_list', {
        item_count: params.itemCount,
        savings_brl: valueBrl,
        cheapest_store: params.cheapestStore,
      });
    }
  } catch {
    // ignora falha de rastreamento em adblockers
  }
}

export function trackLeadTrial(params: { isNewTrial: boolean; method: string }) {
  try {
    const fbq = getFbq();
    if (fbq && META_PIXEL_ID) {
      fbq('track', 'Lead', {
        content_name: params.isNewTrial ? 'Ativacao 7 dias gratis' : 'Login conta Cestavoa',
        status: params.method,
      });
      if (params.isNewTrial) {
        fbq('track', 'StartTrial', { value: 0, currency: 'BRL', predicted_ltv: 39.6 });
      }
    }
    const gtag = getGtag();
    if (gtag && (GA_MEASUREMENT_ID || GOOGLE_ADS_ID)) {
      gtag('event', 'generate_lead', {
        method: params.method,
        is_new_trial: params.isNewTrial,
      });
      if (params.isNewTrial && GOOGLE_ADS_ID && GOOGLE_ADS_LEAD_LABEL) {
        gtag('event', 'conversion', {
          send_to: `${GOOGLE_ADS_ID}/${GOOGLE_ADS_LEAD_LABEL}`,
        });
      }
    }
  } catch {
    // ignora falha de adblockers
  }
}

export function trackInitiateCheckout(params: { planChoice: string; amountCents: number }) {
  const valueBrl = Math.round(Math.max(0, params.amountCents)) / 100;
  try {
    const fbq = getFbq();
    if (fbq && META_PIXEL_ID) {
      fbq('track', 'InitiateCheckout', {
        content_name: params.planChoice,
        value: valueBrl,
        currency: 'BRL',
        num_items: 1,
      });
    }
    const gtag = getGtag();
    if (gtag && (GA_MEASUREMENT_ID || GOOGLE_ADS_ID)) {
      gtag('event', 'begin_checkout', {
        currency: 'BRL',
        value: valueBrl,
        items: [{ item_id: params.planChoice, item_name: params.planChoice, price: valueBrl }],
      });
    }
  } catch {
    // ignora falha de adblockers
  }
}

export function trackPurchase(params: {
  paymentId: string;
  planChoice: string;
  amountCents: number;
  paymentMethod?: string | null;
}) {
  if (typeof window === 'undefined' || !params.paymentId) return;
  const dedupeKey = `cestavoa_tracked_purchase_${params.paymentId}`;
  try {
    if (window.sessionStorage.getItem(dedupeKey)) return;
    window.sessionStorage.setItem(dedupeKey, '1');
  } catch {
    // segue sem sessionStorage
  }

  const valueBrl = Math.round(Math.max(0, params.amountCents)) / 100;
  try {
    const fbq = getFbq();
    if (fbq && META_PIXEL_ID) {
      fbq(
        'track',
        'Purchase',
        {
          content_name: params.planChoice,
          content_ids: [params.planChoice],
          content_type: 'product',
          value: valueBrl,
          currency: 'BRL',
          payment_method: params.paymentMethod ?? 'mercadopago',
        },
        { eventID: params.paymentId }
      );
    }
    const gtag = getGtag();
    if (gtag && (GA_MEASUREMENT_ID || GOOGLE_ADS_ID)) {
      gtag('event', 'purchase', {
        transaction_id: params.paymentId,
        value: valueBrl,
        currency: 'BRL',
        payment_type: params.paymentMethod ?? 'mercadopago',
        items: [{ item_id: params.planChoice, item_name: params.planChoice, price: valueBrl }],
      });
      if (GOOGLE_ADS_ID && GOOGLE_ADS_PURCHASE_LABEL) {
        gtag('event', 'conversion', {
          send_to: `${GOOGLE_ADS_ID}/${GOOGLE_ADS_PURCHASE_LABEL}`,
          value: valueBrl,
          currency: 'BRL',
          transaction_id: params.paymentId,
        });
      }
    }
  } catch {
    // ignora falha de adblockers
  }
}

export function trackCartOutbound(params: {
  storeName: string;
  totalCents: number;
  itemCount: number;
}) {
  const valueBrl = Math.round(Math.max(0, params.totalCents)) / 100;
  try {
    const fbq = getFbq();
    if (fbq && META_PIXEL_ID) {
      fbq('trackCustom', 'OpenSupermarketCart', {
        store_name: params.storeName,
        value: valueBrl,
        currency: 'BRL',
        num_items: params.itemCount,
      });
    }
    const gtag = getGtag();
    if (gtag && (GA_MEASUREMENT_ID || GOOGLE_ADS_ID)) {
      gtag('event', 'open_supermarket_cart', {
        store_name: params.storeName,
        value: valueBrl,
        currency: 'BRL',
        item_count: params.itemCount,
      });
    }
  } catch {
    // ignora falha de adblockers
  }
}
