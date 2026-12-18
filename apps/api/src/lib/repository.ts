import { randomBytes, randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_STORES,
  type ComparisonResponse,
  type StoreConfig,
  type StoreId,
} from '@cestavoa/shared';

export interface UserRecord {
  id: string;
  phone: string;
  cep: string | null;
  plan: string;
}

export interface CartLinkRecord {
  code: string;
  comparisonId: string;
  storeId: StoreId;
  targetUrl: string;
  clicks: number;
}

export interface SavedListRecord {
  id: string;
  userId: string;
  name: string;
  rawText: string;
  createdAt: string;
}

export interface FeedbackInput {
  userId?: string;
  rawText: string;
  storeId: StoreId;
  wrongSku: string;
  correctSku?: string;
}

export interface AccountRecord {
  accountKey: string;
  email: string | null;
  plan: string;
  trialStartedAt: string | null;
  trialEndsAt: string | null;
  pixPassUntil: string | null;
  proEndsAt: string | null;
  totalSavedCents: number;
  comparisonsCount: number;
  emailVerifiedAt: string | null;
  marketingOptIn: boolean;
  marketingOptInAt: string | null;
  unsubscribeToken: string | null;
}

export interface PaymentRecord {
  id: string;
  accountKey: string;
  email: string;
  planChoice: string;
  amountCents: number;
  paymentMethod: string | null;
  status: string;
  statusDetail: string | null;
  mpPaymentId: string | null;
  qrCode: string | null;
  qrCodeBase64: string | null;
  ticketUrl: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CatalogProductRecord {
  id: string;
  name: string;
  unit: string;
  category: string;
  listLine: string;
  searchQuery: string;
  imageUrl: string | null;
  minPriceCents: number | null;
  maxPriceCents: number | null;
  bestStoreName: string | null;
  sampleBrand: string | null;
  sampleName: string | null;
  unitPriceLabel: string | null;
  discountPercent: number | null;
  availableStores: string[];
  syncedAt: string;
}

export interface AuthCodeRecord {
  id: string;
  email: string;
  codeHash: string;
  marketingOptIn: boolean;
  attempts: number;
  expiresAt: string;
  consumedAt: string | null;
}

export interface AuthSessionRecord {
  token: string;
  accountKey: string;
  email: string;
  expiresAt: string;
}

export interface PageVisitInput {
  path: string;
  clientId?: string | null;
  referrer?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  utmContent?: string | null;
  utmTerm?: string | null;
}

export interface TrafficSourcesSummary {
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
}

export interface SiteReviewRecord {
  id: string;
  accountKey: string;
  email: string;
  authorName: string | null;
  rating: number;
  comment: string | null;
  approved: boolean;
  createdAt: string;
}

export type SupportCategory = 'duvida' | 'sugestao' | 'reclamacao';

export interface SupportMessageRecord {
  id: string;
  accountKey: string | null;
  email: string;
  name: string | null;
  category: SupportCategory;
  message: string;
  status: 'open' | 'resolved';
  createdAt: string;
  resolvedAt: string | null;
}

export interface AdminDashboardMetrics {
  generatedAt: string;
  diagnostics: { storage: 'supabase' | 'memory'; errors: string[] };
  visits: { today: number; last7Days: number; last30Days: number; total: number };
  trafficSources: TrafficSourcesSummary;
  accounts: {
    total: number;
    verifiedEmails: number;
    marketingOptIn: number;
    byPlan: { trial: number; free: number; pro: number; activePixPass: number };
    recent: AccountRecord[];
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
    list: SiteReviewRecord[];
  };
  support: {
    openCount: number;
    total: number;
    list: SupportMessageRecord[];
  };
  feedbacks: Array<{
    rawText: string;
    storeId: string;
    wrongSku: string;
    createdAt?: string;
  }>;
  payments: {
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

export interface UpgradeIntentInput {
  accountKey: string;
  email?: string | null;
  planChoice: string;
  estimatedSavingsCents: number;
}

export interface Repository {
  getActiveStores(): Promise<StoreConfig[]>;
  getOrCreateUserByPhone(phone: string): Promise<UserRecord>;
  updateUserCep(userId: string, cep: string): Promise<void>;
  getBrandPrefs(userId: string): Promise<Record<string, string>>;
  setBrandPref(userId: string, term: string, brand: string): Promise<void>;
  saveComparison(cep: string, rawText: string, result: ComparisonResponse, userId?: string): Promise<void>;
  getComparison(comparisonId: string): Promise<ComparisonResponse | null>;
  updateComparison(comparisonId: string, result: ComparisonResponse): Promise<void>;
  createCartLink(comparisonId: string, storeId: StoreId, targetUrl: string): Promise<CartLinkRecord>;
  resolveAndCountCartLink(code: string): Promise<CartLinkRecord | null>;
  saveFeedback(input: FeedbackInput): Promise<void>;
  saveList(userId: string, name: string, rawText: string): Promise<SavedListRecord>;
  getLists(userId: string): Promise<SavedListRecord[]>;
  markWebhookProcessed(messageId: string): Promise<boolean>;
  findAccountByEmail(email: string): Promise<AccountRecord | null>;
  getOrCreateAccount(accountKey: string, email?: string | null): Promise<AccountRecord>;
  activateTrial(
    email: string,
    fallbackAccountKey?: string | null
  ): Promise<{ account: AccountRecord; alreadyUsed: boolean }>;
  getMonthlyComparisonsUsed(accountKey: string, monthKey: string): Promise<number>;
  recordComparisonUsage(accountKey: string, monthKey: string, savingsCents: number): Promise<void>;
  saveUpgradeIntent(input: UpgradeIntentInput): Promise<void>;
  createAuthCode(
    email: string,
    codeHash: string,
    marketingOptIn: boolean,
    expiresAt: string
  ): Promise<void>;
  getLatestActiveAuthCode(email: string): Promise<AuthCodeRecord | null>;
  incrementAuthCodeAttempts(id: string): Promise<void>;
  consumeAuthCode(id: string): Promise<void>;
  createAuthSession(
    accountKey: string,
    email: string,
    expiresAt: string
  ): Promise<AuthSessionRecord>;
  getAuthSession(token: string): Promise<AuthSessionRecord | null>;
  deleteAuthSession(token: string): Promise<void>;
  markEmailVerifiedAndOptIn(
    email: string,
    marketingOptIn: boolean,
    fallbackAccountKey?: string | null
  ): Promise<{ account: AccountRecord; trialJustActivated: boolean; alreadyUsed: boolean }>;
  unsubscribeByToken(token: string): Promise<boolean>;
  listVerifiedEmailAccounts(): Promise<AccountRecord[]>;
  hasEmailBeenSent(accountKey: string, campaignKey: string): Promise<boolean>;
  recordEmailSent(
    accountKey: string,
    email: string,
    campaignKey: string,
    providerId?: string | null
  ): Promise<void>;
  recordPageVisit(input: PageVisitInput): Promise<void>;
  createSiteReview(input: {
    accountKey: string;
    email: string;
    authorName?: string | null;
    rating: number;
    comment?: string | null;
  }): Promise<SiteReviewRecord>;
  listApprovedReviews(limit?: number): Promise<{
    averageRating: number;
    total: number;
    reviews: SiteReviewRecord[];
  }>;
  toggleReviewApproved(id: string, approved: boolean): Promise<boolean>;
  createSupportMessage(input: {
    accountKey?: string | null;
    email: string;
    name?: string | null;
    category: SupportCategory;
    message: string;
  }): Promise<SupportMessageRecord>;
  resolveSupportMessage(id: string): Promise<boolean>;
  createPaymentRecord(input: {
    accountKey: string;
    email: string;
    planChoice: string;
    amountCents: number;
    paymentMethod?: string | null;
  }): Promise<PaymentRecord>;
  updatePaymentRecord(
    id: string,
    patch: Partial<
      Pick<
        PaymentRecord,
        | 'paymentMethod'
        | 'status'
        | 'statusDetail'
        | 'mpPaymentId'
        | 'qrCode'
        | 'qrCodeBase64'
        | 'ticketUrl'
        | 'paidAt'
      >
    >
  ): Promise<PaymentRecord | null>;
  getPaymentById(id: string): Promise<PaymentRecord | null>;
  getPaymentByMpId(mpPaymentId: string): Promise<PaymentRecord | null>;
  grantPaidPlanAccess(
    accountKey: string,
    email: string,
    planChoice: 'pro_monthly' | 'pro_yearly' | 'pix_single'
  ): Promise<AccountRecord>;
  listCatalogProducts(category?: string): Promise<CatalogProductRecord[]>;
  upsertCatalogProducts(records: CatalogProductRecord[]): Promise<void>;
  getAdminDashboardMetrics(): Promise<AdminDashboardMetrics>;
}

function generateShortCode(): string {
  return randomBytes(4).toString('base64url').slice(0, 6);
}

function classifyVisitSource(row: {
  referrer?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
}): { source: string; medium: string } {
  const utmSrc = row.utmSource?.trim().toLowerCase();
  if (utmSrc) {
    return {
      source: utmSrc,
      medium: row.utmMedium?.trim().toLowerCase() || 'campanha',
    };
  }

  const ref = row.referrer?.trim();
  if (ref) {
    try {
      const host = new URL(ref).hostname.toLowerCase().replace(/^www\./, '');
      if (host.includes('instagram.')) return { source: 'instagram', medium: 'organico' };
      if (host.includes('facebook.') || host === 'fb.com') {
        return { source: 'facebook', medium: 'organico' };
      }
      if (host.includes('tiktok.')) return { source: 'tiktok', medium: 'organico' };
      if (host.includes('google.')) return { source: 'google', medium: 'organico' };
      if (host.includes('youtube.') || host === 'youtu.be') {
        return { source: 'youtube', medium: 'organico' };
      }
      if (host.includes('whatsapp') || host === 'wa.me') {
        return { source: 'whatsapp', medium: 'referencia' };
      }
      if (host && !host.includes('cestavoa.') && !host.includes('localhost')) {
        return { source: host, medium: 'referencia' };
      }
    } catch {
      const lower = ref.toLowerCase();
      if (lower.includes('instagram')) return { source: 'instagram', medium: 'organico' };
      if (lower.includes('facebook')) return { source: 'facebook', medium: 'organico' };
      if (lower.includes('tiktok')) return { source: 'tiktok', medium: 'organico' };
      if (lower.includes('google')) return { source: 'google', medium: 'organico' };
    }
  }

  return { source: 'direto', medium: 'direto' };
}

function buildTrafficSources(
  rows: Array<{
    path: string;
    referrer?: string | null;
    utmSource?: string | null;
    utmMedium?: string | null;
    utmCampaign?: string | null;
    utmContent?: string | null;
    createdAt: string;
  }>
): TrafficSourcesSummary {
  const sourceMap = new Map<string, { source: string; medium: string; visits: number }>();
  const campaignMap = new Map<
    string,
    { campaign: string; source: string; content: string | null; visits: number }
  >();
  const recent: TrafficSourcesSummary['recent'] = [];

  const sorted = [...rows].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  for (const r of sorted) {
    const { source, medium } = classifyVisitSource(r);
    const srcKey = `${source}::${medium}`;
    const prevSrc = sourceMap.get(srcKey);
    if (prevSrc) {
      prevSrc.visits += 1;
    } else {
      sourceMap.set(srcKey, { source, medium, visits: 1 });
    }

    const campaign = r.utmCampaign?.trim() || null;
    const content = r.utmContent?.trim() || null;
    if (campaign) {
      const campKey = `${campaign}::${source}::${content ?? ''}`;
      const prevCamp = campaignMap.get(campKey);
      if (prevCamp) {
        prevCamp.visits += 1;
      } else {
        campaignMap.set(campKey, { campaign, source, content, visits: 1 });
      }
    }

    if (recent.length < 20) {
      recent.push({
        path: r.path || '/',
        source,
        medium,
        campaign,
        content,
        referrer: r.referrer ?? null,
        createdAt: r.createdAt,
      });
    }
  }

  return {
    bySource: Array.from(sourceMap.values())
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 12),
    byCampaign: Array.from(campaignMap.values())
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 15),
    recent,
  };
}

/** Repositório em memória completo para desenvolvimento e testes sem infraestrutura externa. */
export class InMemoryRepository implements Repository {
  private readonly stores: StoreConfig[] = DEFAULT_STORES.map((s) => ({ ...s }));
  private readonly usersByPhone = new Map<string, UserRecord>();
  private readonly brandPrefs = new Map<string, Map<string, string>>();
  private readonly comparisons = new Map<string, ComparisonResponse>();
  private readonly comparisonLog: Array<{
    id: string;
    cep: string;
    itemCount: number;
    cheapestStoreName: string;
    savingsCents: number;
    createdAt: string;
  }> = [];
  private readonly cartLinks = new Map<string, CartLinkRecord>();
  private readonly feedbacks: Array<FeedbackInput & { createdAt: string }> = [];
  private readonly lists: SavedListRecord[] = [];
  private readonly webhookIds = new Set<string>();
  private readonly accounts = new Map<string, AccountRecord>();
  private readonly monthlyUsage = new Map<string, number>();
  private readonly upgradeIntents: Array<UpgradeIntentInput & { createdAt: string }> = [];
  private readonly authCodes: AuthCodeRecord[] = [];
  private readonly authSessions = new Map<string, AuthSessionRecord>();
  private readonly sentEmails = new Set<string>();
  private readonly pageVisits: Array<PageVisitInput & { createdAt: string }> = [];
  private readonly siteReviews: SiteReviewRecord[] = [];
  private readonly supportMessages: SupportMessageRecord[] = [];
  private readonly payments: PaymentRecord[] = [];
  private readonly catalogProducts = new Map<string, CatalogProductRecord>();

  async getActiveStores(): Promise<StoreConfig[]> {
    return this.stores.filter((s) => s.active);
  }

  async getOrCreateUserByPhone(phone: string): Promise<UserRecord> {
    const existing = this.usersByPhone.get(phone);
    if (existing) return existing;
    const created: UserRecord = { id: randomUUID(), phone, cep: null, plan: 'free' };
    this.usersByPhone.set(phone, created);
    return created;
  }

  async updateUserCep(userId: string, cep: string): Promise<void> {
    for (const user of this.usersByPhone.values()) {
      if (user.id === userId) {
        user.cep = cep;
      }
    }
  }

  async getBrandPrefs(userId: string): Promise<Record<string, string>> {
    const prefs = this.brandPrefs.get(userId);
    return prefs ? Object.fromEntries(prefs.entries()) : {};
  }

  async setBrandPref(userId: string, term: string, brand: string): Promise<void> {
    let prefs = this.brandPrefs.get(userId);
    if (!prefs) {
      prefs = new Map();
      this.brandPrefs.set(userId, prefs);
    }
    prefs.set(term.toLowerCase(), brand);
  }

  async saveComparison(cep: string, _rawText: string, result: ComparisonResponse): Promise<void> {
    this.comparisons.set(result.comparisonId, result);
    this.comparisonLog.unshift({
      id: result.comparisonId,
      cep,
      itemCount: result.items.length,
      cheapestStoreName: result.stores[0]?.storeName ?? 'Mercado',
      savingsCents: result.savingsCents,
      createdAt: result.quotedAt ?? new Date().toISOString(),
    });
  }

  async getComparison(comparisonId: string): Promise<ComparisonResponse | null> {
    return this.comparisons.get(comparisonId) ?? null;
  }

  async updateComparison(comparisonId: string, result: ComparisonResponse): Promise<void> {
    this.comparisons.set(comparisonId, result);
  }

  async createCartLink(
    comparisonId: string,
    storeId: StoreId,
    targetUrl: string
  ): Promise<CartLinkRecord> {
    let code = generateShortCode();
    while (this.cartLinks.has(code)) {
      code = generateShortCode();
    }
    const record: CartLinkRecord = { code, comparisonId, storeId, targetUrl, clicks: 0 };
    this.cartLinks.set(code, record);
    return record;
  }

  async resolveAndCountCartLink(code: string): Promise<CartLinkRecord | null> {
    const record = this.cartLinks.get(code);
    if (!record) return null;
    record.clicks += 1;
    return { ...record };
  }

  async saveFeedback(input: FeedbackInput): Promise<void> {
    this.feedbacks.unshift({ ...input, createdAt: new Date().toISOString() });
  }

  async saveList(userId: string, name: string, rawText: string): Promise<SavedListRecord> {
    const record: SavedListRecord = {
      id: randomUUID(),
      userId,
      name,
      rawText,
      createdAt: new Date().toISOString(),
    };
    this.lists.push(record);
    return record;
  }

  async getLists(userId: string): Promise<SavedListRecord[]> {
    return this.lists.filter((l) => l.userId === userId);
  }

  async markWebhookProcessed(messageId: string): Promise<boolean> {
    if (this.webhookIds.has(messageId)) return false;
    this.webhookIds.add(messageId);
    return true;
  }

  async findAccountByEmail(email: string): Promise<AccountRecord | null> {
    const clean = email.trim().toLowerCase();
    if (!clean) return null;
    const found = this.accounts.get(`email:${clean}`);
    return found ? { ...found } : null;
  }

  async getOrCreateAccount(accountKey: string, email?: string | null): Promise<AccountRecord> {
    const existing = this.accounts.get(accountKey);
    if (existing) {
      if (email && !existing.email) existing.email = email;
      return { ...existing };
    }
    const created: AccountRecord = {
      accountKey,
      email: email ?? null,
      plan: 'free',
      trialStartedAt: null,
      trialEndsAt: null,
      pixPassUntil: null,
      proEndsAt: null,
      totalSavedCents: 0,
      comparisonsCount: 0,
      emailVerifiedAt: null,
      marketingOptIn: false,
      marketingOptInAt: null,
      unsubscribeToken: null,
    };
    this.accounts.set(accountKey, created);
    return { ...created };
  }

  async activateTrial(
    email: string,
    fallbackAccountKey?: string | null
  ): Promise<{ account: AccountRecord; alreadyUsed: boolean }> {
    const cleanEmail = email.trim().toLowerCase();
    const accountKey = `email:${cleanEmail}`;
    const existing = await this.getOrCreateAccount(accountKey, cleanEmail);
    if (existing.trialStartedAt) {
      return { account: existing, alreadyUsed: true };
    }

    const now = new Date();
    const ends = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const anonStats =
      fallbackAccountKey && fallbackAccountKey !== accountKey
        ? this.accounts.get(fallbackAccountKey)
        : undefined;

    const updated: AccountRecord = {
      ...existing,
      email: cleanEmail,
      plan: existing.plan === 'pro' ? 'pro' : 'trial',
      trialStartedAt: now.toISOString(),
      trialEndsAt: ends.toISOString(),
      totalSavedCents: existing.totalSavedCents || anonStats?.totalSavedCents || 0,
      comparisonsCount: existing.comparisonsCount || anonStats?.comparisonsCount || 0,
    };
    this.accounts.set(accountKey, updated);
    return { account: { ...updated }, alreadyUsed: false };
  }

  async getMonthlyComparisonsUsed(accountKey: string, monthKey: string): Promise<number> {
    return this.monthlyUsage.get(`${accountKey}:${monthKey}`) ?? 0;
  }

  async recordComparisonUsage(
    accountKey: string,
    monthKey: string,
    savingsCents: number
  ): Promise<void> {
    const acc = await this.getOrCreateAccount(accountKey);
    acc.comparisonsCount += 1;
    acc.totalSavedCents += Math.max(0, savingsCents);
    this.accounts.set(accountKey, acc);

    const key = `${accountKey}:${monthKey}`;
    this.monthlyUsage.set(key, (this.monthlyUsage.get(key) ?? 0) + 1);
  }

  async saveUpgradeIntent(input: UpgradeIntentInput): Promise<void> {
    this.upgradeIntents.unshift({ ...input, createdAt: new Date().toISOString() });
  }

  async createAuthCode(
    email: string,
    codeHash: string,
    marketingOptIn: boolean,
    expiresAt: string
  ): Promise<void> {
    this.authCodes.push({
      id: randomUUID(),
      email: email.trim().toLowerCase(),
      codeHash,
      marketingOptIn,
      attempts: 0,
      expiresAt,
      consumedAt: null,
    });
  }

  async getLatestActiveAuthCode(email: string): Promise<AuthCodeRecord | null> {
    const clean = email.trim().toLowerCase();
    for (let i = this.authCodes.length - 1; i >= 0; i -= 1) {
      const rec = this.authCodes[i];
      if (rec.email === clean && !rec.consumedAt) {
        return { ...rec };
      }
    }
    return null;
  }

  async incrementAuthCodeAttempts(id: string): Promise<void> {
    const rec = this.authCodes.find((c) => c.id === id);
    if (rec) rec.attempts += 1;
  }

  async consumeAuthCode(id: string): Promise<void> {
    const rec = this.authCodes.find((c) => c.id === id);
    if (rec) rec.consumedAt = new Date().toISOString();
  }

  async createAuthSession(
    accountKey: string,
    email: string,
    expiresAt: string
  ): Promise<AuthSessionRecord> {
    const session: AuthSessionRecord = {
      token: randomBytes(24).toString('base64url'),
      accountKey,
      email: email.trim().toLowerCase(),
      expiresAt,
    };
    this.authSessions.set(session.token, session);
    return { ...session };
  }

  async getAuthSession(token: string): Promise<AuthSessionRecord | null> {
    const session = this.authSessions.get(token);
    if (!session) return null;
    if (new Date(session.expiresAt).getTime() <= Date.now()) {
      this.authSessions.delete(token);
      return null;
    }
    return { ...session };
  }

  async deleteAuthSession(token: string): Promise<void> {
    this.authSessions.delete(token);
  }

  async markEmailVerifiedAndOptIn(
    email: string,
    marketingOptIn: boolean,
    fallbackAccountKey?: string | null
  ): Promise<{ account: AccountRecord; trialJustActivated: boolean; alreadyUsed: boolean }> {
    const cleanEmail = email.trim().toLowerCase();
    const accountKey = `email:${cleanEmail}`;
    const existing = await this.getOrCreateAccount(accountKey, cleanEmail);
    const now = new Date();
    const nowIso = now.toISOString();
    const alreadyUsed = Boolean(existing.trialStartedAt);
    const endsIso = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const anonStats =
      fallbackAccountKey && fallbackAccountKey !== accountKey
        ? this.accounts.get(fallbackAccountKey)
        : undefined;

    const updated: AccountRecord = {
      ...existing,
      email: cleanEmail,
      emailVerifiedAt: existing.emailVerifiedAt ?? nowIso,
      marketingOptIn: existing.marketingOptIn || marketingOptIn,
      marketingOptInAt:
        existing.marketingOptInAt ?? (marketingOptIn ? nowIso : null),
      unsubscribeToken: existing.unsubscribeToken ?? randomBytes(16).toString('hex'),
      plan: existing.plan === 'pro' ? 'pro' : !alreadyUsed ? 'trial' : existing.plan,
      trialStartedAt: existing.trialStartedAt ?? nowIso,
      trialEndsAt: existing.trialEndsAt ?? endsIso,
      totalSavedCents: existing.totalSavedCents || anonStats?.totalSavedCents || 0,
      comparisonsCount: existing.comparisonsCount || anonStats?.comparisonsCount || 0,
    };
    this.accounts.set(accountKey, updated);
    return {
      account: { ...updated },
      trialJustActivated: !alreadyUsed,
      alreadyUsed,
    };
  }

  async unsubscribeByToken(token: string): Promise<boolean> {
    for (const acc of this.accounts.values()) {
      if (acc.unsubscribeToken === token) {
        acc.marketingOptIn = false;
        return true;
      }
    }
    return false;
  }

  async listVerifiedEmailAccounts(): Promise<AccountRecord[]> {
    return Array.from(this.accounts.values())
      .filter((a) => Boolean(a.email && a.emailVerifiedAt))
      .map((a) => ({ ...a }));
  }

  async hasEmailBeenSent(accountKey: string, campaignKey: string): Promise<boolean> {
    return this.sentEmails.has(`${accountKey}:${campaignKey}`);
  }

  async recordEmailSent(
    accountKey: string,
    _email: string,
    campaignKey: string,
    _providerId?: string | null
  ): Promise<void> {
    this.sentEmails.add(`${accountKey}:${campaignKey}`);
  }

  async recordPageVisit(input: PageVisitInput): Promise<void> {
    this.pageVisits.unshift({ ...input, createdAt: new Date().toISOString() });
  }

  async createSiteReview(input: {
    accountKey: string;
    email: string;
    authorName?: string | null;
    rating: number;
    comment?: string | null;
  }): Promise<SiteReviewRecord> {
    const rec: SiteReviewRecord = {
      id: randomUUID(),
      accountKey: input.accountKey,
      email: input.email.trim().toLowerCase(),
      authorName: input.authorName?.trim() || null,
      rating: Math.max(1, Math.min(5, Math.round(input.rating))),
      comment: input.comment?.trim() || null,
      approved: true,
      createdAt: new Date().toISOString(),
    };
    this.siteReviews.unshift(rec);
    return { ...rec };
  }

  async listApprovedReviews(limit = 20): Promise<{
    averageRating: number;
    total: number;
    reviews: SiteReviewRecord[];
  }> {
    const approved = this.siteReviews.filter((r) => r.approved);
    const total = approved.length;
    const sum = approved.reduce((acc, r) => acc + r.rating, 0);
    return {
      averageRating: total > 0 ? Math.round((sum / total) * 10) / 10 : 0,
      total,
      reviews: approved.slice(0, limit).map((r) => ({ ...r })),
    };
  }

  async toggleReviewApproved(id: string, approved: boolean): Promise<boolean> {
    const rec = this.siteReviews.find((r) => r.id === id);
    if (!rec) return false;
    rec.approved = approved;
    return true;
  }

  async createSupportMessage(input: {
    accountKey?: string | null;
    email: string;
    name?: string | null;
    category: SupportCategory;
    message: string;
  }): Promise<SupportMessageRecord> {
    const rec: SupportMessageRecord = {
      id: randomUUID(),
      accountKey: input.accountKey ?? null,
      email: input.email.trim().toLowerCase(),
      name: input.name?.trim() || null,
      category: input.category,
      message: input.message.trim(),
      status: 'open',
      createdAt: new Date().toISOString(),
      resolvedAt: null,
    };
    this.supportMessages.unshift(rec);
    return { ...rec };
  }

  async resolveSupportMessage(id: string): Promise<boolean> {
    const rec = this.supportMessages.find((m) => m.id === id);
    if (!rec) return false;
    rec.status = 'resolved';
    rec.resolvedAt = new Date().toISOString();
    return true;
  }

  async listCatalogProducts(category?: string): Promise<CatalogProductRecord[]> {
    const all = Array.from(this.catalogProducts.values()).map((r) => ({
      ...r,
      availableStores: [...r.availableStores],
    }));
    if (!category || category === 'Todos') return all;
    return all.filter((r) => r.category === category);
  }

  async upsertCatalogProducts(records: CatalogProductRecord[]): Promise<void> {
    for (const r of records) {
      this.catalogProducts.set(r.id, { ...r, availableStores: [...r.availableStores] });
    }
  }

  async createPaymentRecord(input: {
    accountKey: string;
    email: string;
    planChoice: string;
    amountCents: number;
    paymentMethod?: string | null;
  }): Promise<PaymentRecord> {
    const nowIso = new Date().toISOString();
    const rec: PaymentRecord = {
      id: randomUUID(),
      accountKey: input.accountKey,
      email: input.email.trim().toLowerCase(),
      planChoice: input.planChoice,
      amountCents: input.amountCents,
      paymentMethod: input.paymentMethod ?? null,
      status: 'pending',
      statusDetail: null,
      mpPaymentId: null,
      qrCode: null,
      qrCodeBase64: null,
      ticketUrl: null,
      paidAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.payments.unshift(rec);
    return { ...rec };
  }

  async updatePaymentRecord(
    id: string,
    patch: Partial<
      Pick<
        PaymentRecord,
        | 'paymentMethod'
        | 'status'
        | 'statusDetail'
        | 'mpPaymentId'
        | 'qrCode'
        | 'qrCodeBase64'
        | 'ticketUrl'
        | 'paidAt'
      >
    >
  ): Promise<PaymentRecord | null> {
    const rec = this.payments.find((p) => p.id === id);
    if (!rec) return null;
    if (patch.paymentMethod !== undefined) rec.paymentMethod = patch.paymentMethod;
    if (patch.status !== undefined) rec.status = patch.status;
    if (patch.statusDetail !== undefined) rec.statusDetail = patch.statusDetail;
    if (patch.mpPaymentId !== undefined) rec.mpPaymentId = patch.mpPaymentId;
    if (patch.qrCode !== undefined) rec.qrCode = patch.qrCode;
    if (patch.qrCodeBase64 !== undefined) rec.qrCodeBase64 = patch.qrCodeBase64;
    if (patch.ticketUrl !== undefined) rec.ticketUrl = patch.ticketUrl;
    if (patch.paidAt !== undefined) rec.paidAt = patch.paidAt;
    rec.updatedAt = new Date().toISOString();
    return { ...rec };
  }

  async getPaymentById(id: string): Promise<PaymentRecord | null> {
    const rec = this.payments.find((p) => p.id === id);
    return rec ? { ...rec } : null;
  }

  async getPaymentByMpId(mpPaymentId: string): Promise<PaymentRecord | null> {
    const rec = this.payments.find((p) => p.mpPaymentId === mpPaymentId);
    return rec ? { ...rec } : null;
  }

  async grantPaidPlanAccess(
    accountKey: string,
    email: string,
    planChoice: 'pro_monthly' | 'pro_yearly' | 'pix_single'
  ): Promise<AccountRecord> {
    const cleanEmail = email.trim().toLowerCase();
    const existing = await this.getOrCreateAccount(accountKey, cleanEmail);
    const nowMs = Date.now();

    let nextPlan = existing.plan;
    let nextProEndsAt = existing.proEndsAt;
    let nextPixUntil = existing.pixPassUntil;

    if (planChoice === 'pro_monthly' || planChoice === 'pro_yearly') {
      const days = planChoice === 'pro_yearly' ? 365 : 30;
      const baseMs = Math.max(
        nowMs,
        existing.proEndsAt ? new Date(existing.proEndsAt).getTime() : 0
      );
      nextPlan = 'pro';
      nextProEndsAt = new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString();
    } else {
      const baseMs = Math.max(
        nowMs,
        existing.pixPassUntil ? new Date(existing.pixPassUntil).getTime() : 0
      );
      nextPixUntil = new Date(baseMs + 24 * 60 * 60 * 1000).toISOString();
    }

    const updated: AccountRecord = {
      ...existing,
      email: existing.email ?? cleanEmail,
      plan: nextPlan,
      proEndsAt: nextProEndsAt,
      pixPassUntil: nextPixUntil,
    };
    this.accounts.set(accountKey, updated);
    return { ...updated };
  }

  async getAdminDashboardMetrics(): Promise<AdminDashboardMetrics> {
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();
    const d7Ms = now - 7 * 24 * 60 * 60 * 1000;
    const d30Ms = now - 30 * 24 * 60 * 60 * 1000;

    const accountsArr = Array.from(this.accounts.values());
    let trial = 0;
    let free = 0;
    let pro = 0;
    let activePixPass = 0;
    for (const acc of accountsArr) {
      const trialActive = acc.trialEndsAt && new Date(acc.trialEndsAt).getTime() > now;
      const pixActive = acc.pixPassUntil && new Date(acc.pixPassUntil).getTime() > now;
      if (pixActive) activePixPass += 1;
      if (acc.plan === 'pro') pro += 1;
      else if (trialActive) trial += 1;
      else free += 1;
    }

    const byPlanIntents: Record<string, number> = {};
    for (const u of this.upgradeIntents) {
      byPlanIntents[u.planChoice] = (byPlanIntents[u.planChoice] ?? 0) + 1;
    }

    const reviewSum = this.siteReviews.reduce((s, r) => s + r.rating, 0);
    const cartLinkClicks = Array.from(this.cartLinks.values()).reduce((s, c) => s + c.clicks, 0);

    return {
      generatedAt: new Date().toISOString(),
      diagnostics: {
        storage: 'memory',
        errors: ['API rodando em memória (SUPABASE_URL ou SUPABASE_SERVICE_KEY não configurados).'],
      },
      visits: {
        today: this.pageVisits.filter((v) => new Date(v.createdAt).getTime() >= todayMs).length,
        last7Days: this.pageVisits.filter((v) => new Date(v.createdAt).getTime() >= d7Ms).length,
        last30Days: this.pageVisits.filter((v) => new Date(v.createdAt).getTime() >= d30Ms).length,
        total: this.pageVisits.length,
      },
      trafficSources: buildTrafficSources(
        this.pageVisits.filter((v) => new Date(v.createdAt).getTime() >= d30Ms)
      ),
      accounts: {
        total: accountsArr.length,
        verifiedEmails: accountsArr.filter((a) => Boolean(a.emailVerifiedAt)).length,
        marketingOptIn: accountsArr.filter((a) => a.marketingOptIn).length,
        byPlan: { trial, free, pro, activePixPass },
        recent: accountsArr.slice(-20).reverse(),
      },
      comparisons: {
        total: this.comparisonLog.length,
        today: this.comparisonLog.filter((c) => new Date(c.createdAt).getTime() >= todayMs).length,
        last7Days: this.comparisonLog.filter((c) => new Date(c.createdAt).getTime() >= d7Ms).length,
        totalSavingsCents: this.comparisonLog.reduce((s, c) => s + c.savingsCents, 0),
        cartLinkClicks,
        recent: this.comparisonLog.slice(0, 20),
      },
      upgradeIntents: {
        total: this.upgradeIntents.length,
        byPlan: byPlanIntents,
        recent: this.upgradeIntents.slice(0, 20).map((u) => ({
          email: u.email ?? null,
          planChoice: u.planChoice,
          estimatedSavingsCents: u.estimatedSavingsCents,
          createdAt: u.createdAt,
        })),
      },
      reviews: {
        total: this.siteReviews.length,
        averageRating:
          this.siteReviews.length > 0
            ? Math.round((reviewSum / this.siteReviews.length) * 10) / 10
            : 0,
        list: this.siteReviews.slice(0, 30),
      },
      support: {
        openCount: this.supportMessages.filter((m) => m.status === 'open').length,
        total: this.supportMessages.length,
        list: this.supportMessages.slice(0, 30),
      },
      feedbacks: this.feedbacks.slice(0, 20).map((f) => ({
        rawText: f.rawText,
        storeId: f.storeId,
        wrongSku: f.wrongSku,
        createdAt: f.createdAt,
      })),
      payments: {
        total: this.payments.length,
        approvedCount: this.payments.filter((p) => p.status === 'approved').length,
        pendingCount: this.payments.filter(
          (p) => p.status === 'pending' || p.status === 'in_process'
        ).length,
        totalRevenueCents: this.payments
          .filter((p) => p.status === 'approved')
          .reduce((s, p) => s + p.amountCents, 0),
        recent: this.payments.slice(0, 25).map((p) => ({
          id: p.id,
          email: p.email,
          planChoice: p.planChoice,
          amountCents: p.amountCents,
          paymentMethod: p.paymentMethod,
          status: p.status,
          createdAt: p.createdAt,
          paidAt: p.paidAt,
        })),
      },
    };
  }
}

/** Repositório conectado ao Supabase (Postgres), mantendo cache de comparação em memória se necessário. */
export class SupabaseRepository implements Repository {
  private readonly client: SupabaseClient;
  private readonly fallback = new InMemoryRepository();

  constructor(url: string, serviceKey: string) {
    const cleanUrl = url.trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/$/, '');
    this.client = createClient(cleanUrl, serviceKey.trim(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async getActiveStores(): Promise<StoreConfig[]> {
    const { data, error } = await this.client
      .from('stores')
      .select('*')
      .eq('active', true);

    if (error || !data || data.length === 0) {
      return this.fallback.getActiveStores();
    }

    return data.map((row) => {
      const defaults = DEFAULT_STORES.find((s) => s.id === row.id);
      const minOrder = Number(row.min_order_cents ?? 0);
      return {
        id: row.id as StoreId,
        name: row.name as string,
        group: (row.group_name as string) ?? defaults?.group ?? '',
        platform: row.platform as 'vtex' | 'vipcommerce',
        baseUrl: row.base_url as string,
        checkoutBaseUrl: (row.checkout_base_url as string | null) ?? (row.base_url as string),
        salesChannel: (row.sales_channel as string) ?? '1',
        searchMode: (row.search_mode as 'intelligent-search' | 'catalog-system') ?? 'catalog-system',
        minOrderCents: minOrder > 0 ? minOrder : (defaults?.minOrderCents ?? 0),
        estimatedShippingCents: Number(
          row.estimated_shipping_cents ?? defaults?.estimatedShippingCents ?? 0
        ),
        shippingNote: (row.shipping_note as string | null) ?? defaults?.shippingNote ?? '',
        active: Boolean(row.active),
      };
    });
  }

  async getOrCreateUserByPhone(phone: string): Promise<UserRecord> {
    const { data: existing } = await this.client
      .from('users')
      .select('id, phone, cep, plan')
      .eq('phone', phone)
      .maybeSingle();

    if (existing) {
      return existing as UserRecord;
    }

    const { data: inserted, error } = await this.client
      .from('users')
      .insert({ phone })
      .select('id, phone, cep, plan')
      .single();

    if (error || !inserted) return this.fallback.getOrCreateUserByPhone(phone);
    return inserted as UserRecord;
  }

  async updateUserCep(userId: string, cep: string): Promise<void> {
    await this.client.from('users').update({ cep }).eq('id', userId);
  }

  async getBrandPrefs(userId: string): Promise<Record<string, string>> {
    const { data } = await this.client
      .from('user_brand_prefs')
      .select('term, brand')
      .eq('user_id', userId);

    const out: Record<string, string> = {};
    for (const row of data ?? []) {
      out[String(row.term)] = String(row.brand);
    }
    return out;
  }

  async setBrandPref(userId: string, term: string, brand: string): Promise<void> {
    await this.client
      .from('user_brand_prefs')
      .upsert({ user_id: userId, term: term.toLowerCase(), brand });
  }

  async saveComparison(
    cep: string,
    rawText: string,
    result: ComparisonResponse,
    userId?: string
  ): Promise<void> {
    await this.fallback.saveComparison(cep, rawText, result);
    const { error } = await this.client.from('comparisons').insert({
      id: result.comparisonId,
      user_id: userId ?? null,
      cep,
      raw_text: rawText,
      result_json: result,
    });
    // Se userId não existir na tabela users (visitante web anônimo), salva sem FK
    if (error && userId) {
      await this.client.from('comparisons').insert({
        id: result.comparisonId,
        user_id: null,
        cep,
        raw_text: rawText,
        result_json: result,
      });
    }
  }

  async getComparison(comparisonId: string): Promise<ComparisonResponse | null> {
    const { data } = await this.client
      .from('comparisons')
      .select('result_json')
      .eq('id', comparisonId)
      .maybeSingle();
    if (data?.result_json) return data.result_json as ComparisonResponse;
    return this.fallback.getComparison(comparisonId);
  }

  async updateComparison(comparisonId: string, result: ComparisonResponse): Promise<void> {
    await this.fallback.updateComparison(comparisonId, result);
    await this.client
      .from('comparisons')
      .update({ result_json: result })
      .eq('id', comparisonId);
  }

  async createCartLink(
    comparisonId: string,
    storeId: StoreId,
    targetUrl: string
  ): Promise<CartLinkRecord> {
    const code = generateShortCode();
    const { error } = await this.client.from('cart_links').insert({
      code,
      comparison_id: comparisonId,
      store_id: storeId,
      target_url: targetUrl,
    });
    if (error) return this.fallback.createCartLink(comparisonId, storeId, targetUrl);
    return { code, comparisonId, storeId, targetUrl, clicks: 0 };
  }

  async resolveAndCountCartLink(code: string): Promise<CartLinkRecord | null> {
    const { data } = await this.client
      .from('cart_links')
      .select('code, comparison_id, store_id, target_url, clicks')
      .eq('code', code)
      .maybeSingle();

    if (!data) return this.fallback.resolveAndCountCartLink(code);

    const nextClicks = Number(data.clicks ?? 0) + 1;
    await this.client.from('cart_links').update({ clicks: nextClicks }).eq('code', code);

    return {
      code: data.code as string,
      comparisonId: data.comparison_id as string,
      storeId: data.store_id as StoreId,
      targetUrl: data.target_url as string,
      clicks: nextClicks,
    };
  }

  async saveFeedback(input: FeedbackInput): Promise<void> {
    await this.fallback.saveFeedback(input);
    const { error } = await this.client.from('match_feedback').insert({
      user_id: input.userId ?? null,
      raw_text: input.rawText,
      store_id: input.storeId,
      wrong_sku: input.wrongSku,
      correct_sku: input.correctSku ?? null,
    });
    if (error && input.userId) {
      await this.client.from('match_feedback').insert({
        user_id: null,
        raw_text: input.rawText,
        store_id: input.storeId,
        wrong_sku: input.wrongSku,
        correct_sku: input.correctSku ?? null,
      });
    }
  }

  async saveList(userId: string, name: string, rawText: string): Promise<SavedListRecord> {
    const { data, error } = await this.client
      .from('lists')
      .insert({ user_id: userId, name, raw_text: rawText })
      .select('id, user_id, name, raw_text, created_at')
      .single();

    if (error || !data) return this.fallback.saveList(userId, name, rawText);
    return {
      id: data.id as string,
      userId: data.user_id as string,
      name: data.name as string,
      rawText: (data.raw_text as string | null) ?? rawText,
      createdAt: data.created_at as string,
    };
  }

  async getLists(userId: string): Promise<SavedListRecord[]> {
    const { data, error } = await this.client
      .from('lists')
      .select('id, user_id, name, raw_text, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(10);
    if (error) return this.fallback.getLists(userId);
    return (data ?? []).map((row) => ({
      id: row.id as string,
      userId: row.user_id as string,
      name: row.name as string,
      rawText: (row.raw_text as string | null) ?? '',
      createdAt: row.created_at as string,
    }));
  }

  async markWebhookProcessed(messageId: string): Promise<boolean> {
    const { error } = await this.client
      .from('processed_webhook_messages')
      .insert({ message_id: messageId });
    return !error;
  }

  private mapAccountRow(row: Record<string, unknown>): AccountRecord {
    return {
      accountKey: String(row.account_key),
      email: (row.email as string | null) ?? null,
      plan: String(row.plan ?? 'free'),
      trialStartedAt: (row.trial_started_at as string | null) ?? null,
      trialEndsAt: (row.trial_ends_at as string | null) ?? null,
      pixPassUntil: (row.pix_pass_until as string | null) ?? null,
      proEndsAt: (row.pro_ends_at as string | null) ?? null,
      totalSavedCents: Number(row.total_saved_cents ?? 0),
      comparisonsCount: Number(row.comparisons_count ?? 0),
      emailVerifiedAt: (row.email_verified_at as string | null) ?? null,
      marketingOptIn: Boolean(row.marketing_opt_in ?? false),
      marketingOptInAt: (row.marketing_opt_in_at as string | null) ?? null,
      unsubscribeToken: (row.unsubscribe_token as string | null) ?? null,
    };
  }

  async findAccountByEmail(email: string): Promise<AccountRecord | null> {
    const clean = email.trim().toLowerCase();
    if (!clean) return null;
    const { data, error } = await this.client
      .from('accounts')
      .select('*')
      .eq('account_key', `email:${clean}`)
      .maybeSingle();

    if (error) return this.fallback.findAccountByEmail(clean);
    if (!data) return null;
    return this.mapAccountRow(data as Record<string, unknown>);
  }

  async getOrCreateAccount(accountKey: string, email?: string | null): Promise<AccountRecord> {
    const { data: existing, error: selErr } = await this.client
      .from('accounts')
      .select('*')
      .eq('account_key', accountKey)
      .maybeSingle();

    if (selErr) return this.fallback.getOrCreateAccount(accountKey, email);
    if (existing) return this.mapAccountRow(existing as Record<string, unknown>);

    const { data: inserted, error: insErr } = await this.client
      .from('accounts')
      .insert({ account_key: accountKey, email: email ?? null, plan: 'free' })
      .select('*')
      .single();

    if (insErr || !inserted) return this.fallback.getOrCreateAccount(accountKey, email);
    return this.mapAccountRow(inserted as Record<string, unknown>);
  }

  async activateTrial(
    email: string,
    fallbackAccountKey?: string | null
  ): Promise<{ account: AccountRecord; alreadyUsed: boolean }> {
    const cleanEmail = email.trim().toLowerCase();
    const accountKey = `email:${cleanEmail}`;
    const existing = await this.getOrCreateAccount(accountKey, cleanEmail);
    if (existing.trialStartedAt) {
      return { account: existing, alreadyUsed: true };
    }

    const now = new Date();
    const ends = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    let carriedSaved = existing.totalSavedCents;
    let carriedCount = existing.comparisonsCount;
    if (fallbackAccountKey && fallbackAccountKey !== accountKey) {
      const prev = await this.getOrCreateAccount(fallbackAccountKey);
      carriedSaved = carriedSaved || prev.totalSavedCents;
      carriedCount = carriedCount || prev.comparisonsCount;
    }

    const { data: updated, error } = await this.client
      .from('accounts')
      .update({
        email: cleanEmail,
        plan: existing.plan === 'pro' ? 'pro' : 'trial',
        trial_started_at: now.toISOString(),
        trial_ends_at: ends.toISOString(),
        total_saved_cents: carriedSaved,
        comparisons_count: carriedCount,
      })
      .eq('account_key', accountKey)
      .select('*')
      .single();

    if (error || !updated) return this.fallback.activateTrial(cleanEmail, fallbackAccountKey);
    return { account: this.mapAccountRow(updated as Record<string, unknown>), alreadyUsed: false };
  }

  async getMonthlyComparisonsUsed(accountKey: string, monthKey: string): Promise<number> {
    const { data, error } = await this.client
      .from('monthly_usage')
      .select('comparisons_used')
      .eq('account_key', accountKey)
      .eq('month_key', monthKey)
      .maybeSingle();

    if (error) return this.fallback.getMonthlyComparisonsUsed(accountKey, monthKey);
    return Number(data?.comparisons_used ?? 0);
  }

  async recordComparisonUsage(
    accountKey: string,
    monthKey: string,
    savingsCents: number
  ): Promise<void> {
    const acc = await this.getOrCreateAccount(accountKey);
    const { error: accErr } = await this.client
      .from('accounts')
      .update({
        comparisons_count: acc.comparisonsCount + 1,
        total_saved_cents: acc.totalSavedCents + Math.max(0, savingsCents),
      })
      .eq('account_key', accountKey);

    if (accErr) {
      await this.fallback.recordComparisonUsage(accountKey, monthKey, savingsCents);
      return;
    }

    const currentUsed = await this.getMonthlyComparisonsUsed(accountKey, monthKey);
    await this.client.from('monthly_usage').upsert({
      account_key: accountKey,
      month_key: monthKey,
      comparisons_used: currentUsed + 1,
    });
  }

  async saveUpgradeIntent(input: UpgradeIntentInput): Promise<void> {
    const { error } = await this.client.from('upgrade_intents').insert({
      account_key: input.accountKey,
      email: input.email ?? null,
      plan_choice: input.planChoice,
      estimated_savings_cents: Math.max(0, input.estimatedSavingsCents),
    });
    if (error) {
      await this.fallback.saveUpgradeIntent(input);
    }
  }

  async createAuthCode(
    email: string,
    codeHash: string,
    marketingOptIn: boolean,
    expiresAt: string
  ): Promise<void> {
    const { error } = await this.client.from('auth_codes').insert({
      email: email.trim().toLowerCase(),
      code_hash: codeHash,
      marketing_opt_in: marketingOptIn,
      expires_at: expiresAt,
    });
    if (error) {
      await this.fallback.createAuthCode(email, codeHash, marketingOptIn, expiresAt);
    }
  }

  async getLatestActiveAuthCode(email: string): Promise<AuthCodeRecord | null> {
    const clean = email.trim().toLowerCase();
    const { data, error } = await this.client
      .from('auth_codes')
      .select('id, email, code_hash, marketing_opt_in, attempts, expires_at, consumed_at')
      .eq('email', clean)
      .is('consumed_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) return this.fallback.getLatestActiveAuthCode(clean);
    if (!data) return null;
    return {
      id: String(data.id),
      email: String(data.email),
      codeHash: String(data.code_hash),
      marketingOptIn: Boolean(data.marketing_opt_in),
      attempts: Number(data.attempts ?? 0),
      expiresAt: String(data.expires_at),
      consumedAt: (data.consumed_at as string | null) ?? null,
    };
  }

  async incrementAuthCodeAttempts(id: string): Promise<void> {
    const { data, error } = await this.client
      .from('auth_codes')
      .select('attempts')
      .eq('id', id)
      .maybeSingle();
    if (error || !data) {
      await this.fallback.incrementAuthCodeAttempts(id);
      return;
    }
    await this.client
      .from('auth_codes')
      .update({ attempts: Number(data.attempts ?? 0) + 1 })
      .eq('id', id);
  }

  async consumeAuthCode(id: string): Promise<void> {
    const { error } = await this.client
      .from('auth_codes')
      .update({ consumed_at: new Date().toISOString() })
      .eq('id', id);
    if (error) {
      await this.fallback.consumeAuthCode(id);
    }
  }

  async createAuthSession(
    accountKey: string,
    email: string,
    expiresAt: string
  ): Promise<AuthSessionRecord> {
    const token = randomBytes(24).toString('base64url');
    const cleanEmail = email.trim().toLowerCase();
    const { error } = await this.client.from('auth_sessions').insert({
      token,
      account_key: accountKey,
      email: cleanEmail,
      expires_at: expiresAt,
    });
    if (error) return this.fallback.createAuthSession(accountKey, cleanEmail, expiresAt);
    return { token, accountKey, email: cleanEmail, expiresAt };
  }

  async getAuthSession(token: string): Promise<AuthSessionRecord | null> {
    const { data, error } = await this.client
      .from('auth_sessions')
      .select('token, account_key, email, expires_at')
      .eq('token', token)
      .maybeSingle();

    if (error) return this.fallback.getAuthSession(token);
    if (!data) return null;
    if (new Date(String(data.expires_at)).getTime() <= Date.now()) {
      await this.deleteAuthSession(token);
      return null;
    }
    return {
      token: String(data.token),
      accountKey: String(data.account_key),
      email: String(data.email),
      expiresAt: String(data.expires_at),
    };
  }

  async deleteAuthSession(token: string): Promise<void> {
    const { error } = await this.client.from('auth_sessions').delete().eq('token', token);
    if (error) {
      await this.fallback.deleteAuthSession(token);
    }
  }

  async markEmailVerifiedAndOptIn(
    email: string,
    marketingOptIn: boolean,
    fallbackAccountKey?: string | null
  ): Promise<{ account: AccountRecord; trialJustActivated: boolean; alreadyUsed: boolean }> {
    const cleanEmail = email.trim().toLowerCase();
    const accountKey = `email:${cleanEmail}`;
    const existing = await this.getOrCreateAccount(accountKey, cleanEmail);
    const now = new Date();
    const nowIso = now.toISOString();
    const alreadyUsed = Boolean(existing.trialStartedAt);
    const endsIso = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

    let carriedSaved = existing.totalSavedCents;
    let carriedCount = existing.comparisonsCount;
    if (!alreadyUsed && fallbackAccountKey && fallbackAccountKey !== accountKey) {
      const prev = await this.getOrCreateAccount(fallbackAccountKey);
      carriedSaved = carriedSaved || prev.totalSavedCents;
      carriedCount = carriedCount || prev.comparisonsCount;
    }

    const { data: updated, error } = await this.client
      .from('accounts')
      .update({
        email: cleanEmail,
        email_verified_at: existing.emailVerifiedAt ?? nowIso,
        marketing_opt_in: existing.marketingOptIn || marketingOptIn,
        marketing_opt_in_at:
          existing.marketingOptInAt ?? (marketingOptIn ? nowIso : null),
        unsubscribe_token: existing.unsubscribeToken ?? randomBytes(16).toString('hex'),
        plan: existing.plan === 'pro' ? 'pro' : !alreadyUsed ? 'trial' : existing.plan,
        trial_started_at: existing.trialStartedAt ?? nowIso,
        trial_ends_at: existing.trialEndsAt ?? endsIso,
        total_saved_cents: carriedSaved,
        comparisons_count: carriedCount,
      })
      .eq('account_key', accountKey)
      .select('*')
      .single();

    if (error || !updated) {
      return this.fallback.markEmailVerifiedAndOptIn(
        cleanEmail,
        marketingOptIn,
        fallbackAccountKey
      );
    }

    return {
      account: this.mapAccountRow(updated as Record<string, unknown>),
      trialJustActivated: !alreadyUsed,
      alreadyUsed,
    };
  }

  async unsubscribeByToken(token: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('accounts')
      .update({ marketing_opt_in: false })
      .eq('unsubscribe_token', token)
      .select('account_key')
      .maybeSingle();

    if (error) return this.fallback.unsubscribeByToken(token);
    return Boolean(data?.account_key);
  }

  async listVerifiedEmailAccounts(): Promise<AccountRecord[]> {
    const { data, error } = await this.client
      .from('accounts')
      .select('*')
      .not('email', 'is', null)
      .not('email_verified_at', 'is', null);

    if (error) return this.fallback.listVerifiedEmailAccounts();
    return (data ?? []).map((row) => this.mapAccountRow(row as Record<string, unknown>));
  }

  async hasEmailBeenSent(accountKey: string, campaignKey: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('email_logs')
      .select('id')
      .eq('account_key', accountKey)
      .eq('campaign_key', campaignKey)
      .maybeSingle();

    if (error) return this.fallback.hasEmailBeenSent(accountKey, campaignKey);
    return Boolean(data?.id);
  }

  async recordEmailSent(
    accountKey: string,
    email: string,
    campaignKey: string,
    providerId?: string | null
  ): Promise<void> {
    const { error } = await this.client.from('email_logs').upsert(
      {
        account_key: accountKey,
        email: email.trim().toLowerCase(),
        campaign_key: campaignKey,
        provider_id: providerId ?? null,
      },
      { onConflict: 'account_key,campaign_key', ignoreDuplicates: true }
    );
    if (error) {
      await this.fallback.recordEmailSent(accountKey, email, campaignKey, providerId);
    }
  }

  async recordPageVisit(input: PageVisitInput): Promise<void> {
    const { error } = await this.client.from('page_visits').insert({
      path: input.path || '/',
      client_id: input.clientId ?? null,
      referrer: input.referrer ?? null,
      utm_source: input.utmSource ?? null,
      utm_medium: input.utmMedium ?? null,
      utm_campaign: input.utmCampaign ?? null,
      utm_content: input.utmContent ?? null,
      utm_term: input.utmTerm ?? null,
    });
    if (error) {
      const { error: baseError } = await this.client.from('page_visits').insert({
        path: input.path || '/',
        client_id: input.clientId ?? null,
        referrer: input.referrer ?? null,
      });
      if (baseError) {
        await this.fallback.recordPageVisit(input);
      }
    }
  }

  private mapReviewRow(row: Record<string, unknown>): SiteReviewRecord {
    return {
      id: String(row.id),
      accountKey: String(row.account_key),
      email: String(row.email),
      authorName: (row.author_name as string | null) ?? null,
      rating: Number(row.rating ?? 5),
      comment: (row.comment as string | null) ?? null,
      approved: Boolean(row.approved ?? true),
      createdAt: String(row.created_at),
    };
  }

  async createSiteReview(input: {
    accountKey: string;
    email: string;
    authorName?: string | null;
    rating: number;
    comment?: string | null;
  }): Promise<SiteReviewRecord> {
    const { data, error } = await this.client
      .from('site_reviews')
      .insert({
        account_key: input.accountKey,
        email: input.email.trim().toLowerCase(),
        author_name: input.authorName?.trim() || null,
        rating: Math.max(1, Math.min(5, Math.round(input.rating))),
        comment: input.comment?.trim() || null,
        approved: true,
      })
      .select('*')
      .single();

    if (error || !data) {
      return this.fallback.createSiteReview(input);
    }
    return this.mapReviewRow(data as Record<string, unknown>);
  }

  async listApprovedReviews(limit = 20): Promise<{
    averageRating: number;
    total: number;
    reviews: SiteReviewRecord[];
  }> {
    const { data, error } = await this.client
      .from('site_reviews')
      .select('*')
      .eq('approved', true)
      .order('created_at', { ascending: false })
      .limit(Math.max(limit, 50));

    if (error) return this.fallback.listApprovedReviews(limit);
    const list = (data ?? []).map((r) => this.mapReviewRow(r as Record<string, unknown>));
    const total = list.length;
    const sum = list.reduce((s, r) => s + r.rating, 0);
    return {
      averageRating: total > 0 ? Math.round((sum / total) * 10) / 10 : 0,
      total,
      reviews: list.slice(0, limit),
    };
  }

  async toggleReviewApproved(id: string, approved: boolean): Promise<boolean> {
    const { data, error } = await this.client
      .from('site_reviews')
      .update({ approved })
      .eq('id', id)
      .select('id')
      .maybeSingle();

    if (error) return this.fallback.toggleReviewApproved(id, approved);
    return Boolean(data?.id);
  }

  private mapSupportRow(row: Record<string, unknown>): SupportMessageRecord {
    const cat = String(row.category ?? 'duvida');
    return {
      id: String(row.id),
      accountKey: (row.account_key as string | null) ?? null,
      email: String(row.email),
      name: (row.name as string | null) ?? null,
      category:
        cat === 'sugestao' || cat === 'reclamacao' ? cat : 'duvida',
      message: String(row.message),
      status: row.status === 'resolved' ? 'resolved' : 'open',
      createdAt: String(row.created_at),
      resolvedAt: (row.resolved_at as string | null) ?? null,
    };
  }

  async createSupportMessage(input: {
    accountKey?: string | null;
    email: string;
    name?: string | null;
    category: SupportCategory;
    message: string;
  }): Promise<SupportMessageRecord> {
    const { data, error } = await this.client
      .from('support_messages')
      .insert({
        account_key: input.accountKey ?? null,
        email: input.email.trim().toLowerCase(),
        name: input.name?.trim() || null,
        category: input.category,
        message: input.message.trim(),
        status: 'open',
      })
      .select('*')
      .single();

    if (error || !data) {
      return this.fallback.createSupportMessage(input);
    }
    return this.mapSupportRow(data as Record<string, unknown>);
  }

  async resolveSupportMessage(id: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('support_messages')
      .update({ status: 'resolved', resolved_at: new Date().toISOString() })
      .eq('id', id)
      .select('id')
      .maybeSingle();

    if (error) return this.fallback.resolveSupportMessage(id);
    return Boolean(data?.id);
  }

  private mapPaymentRow(row: Record<string, unknown>): PaymentRecord {
    return {
      id: String(row.id),
      accountKey: String(row.account_key),
      email: String(row.email),
      planChoice: String(row.plan_choice),
      amountCents: Number(row.amount_cents ?? 0),
      paymentMethod: (row.payment_method as string | null) ?? null,
      status: String(row.status ?? 'pending'),
      statusDetail: (row.status_detail as string | null) ?? null,
      mpPaymentId: (row.mp_payment_id as string | null) ?? null,
      qrCode: (row.qr_code as string | null) ?? null,
      qrCodeBase64: (row.qr_code_base64 as string | null) ?? null,
      ticketUrl: (row.ticket_url as string | null) ?? null,
      paidAt: (row.paid_at as string | null) ?? null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at ?? row.created_at),
    };
  }

  async createPaymentRecord(input: {
    accountKey: string;
    email: string;
    planChoice: string;
    amountCents: number;
    paymentMethod?: string | null;
  }): Promise<PaymentRecord> {
    const { data, error } = await this.client
      .from('payments')
      .insert({
        account_key: input.accountKey,
        email: input.email.trim().toLowerCase(),
        plan_choice: input.planChoice,
        amount_cents: input.amountCents,
        payment_method: input.paymentMethod ?? null,
        status: 'pending',
      })
      .select('*')
      .single();

    if (error || !data) {
      return this.fallback.createPaymentRecord(input);
    }
    return this.mapPaymentRow(data as Record<string, unknown>);
  }

  async updatePaymentRecord(
    id: string,
    patch: Partial<
      Pick<
        PaymentRecord,
        | 'paymentMethod'
        | 'status'
        | 'statusDetail'
        | 'mpPaymentId'
        | 'qrCode'
        | 'qrCodeBase64'
        | 'ticketUrl'
        | 'paidAt'
      >
    >
  ): Promise<PaymentRecord | null> {
    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (patch.paymentMethod !== undefined) updatePayload.payment_method = patch.paymentMethod;
    if (patch.status !== undefined) updatePayload.status = patch.status;
    if (patch.statusDetail !== undefined) updatePayload.status_detail = patch.statusDetail;
    if (patch.mpPaymentId !== undefined) updatePayload.mp_payment_id = patch.mpPaymentId;
    if (patch.qrCode !== undefined) updatePayload.qr_code = patch.qrCode;
    if (patch.qrCodeBase64 !== undefined) updatePayload.qr_code_base64 = patch.qrCodeBase64;
    if (patch.ticketUrl !== undefined) updatePayload.ticket_url = patch.ticketUrl;
    if (patch.paidAt !== undefined) updatePayload.paid_at = patch.paidAt;

    const { data, error } = await this.client
      .from('payments')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error || !data) {
      return this.fallback.updatePaymentRecord(id, patch);
    }
    return this.mapPaymentRow(data as Record<string, unknown>);
  }

  async getPaymentById(id: string): Promise<PaymentRecord | null> {
    const { data, error } = await this.client
      .from('payments')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) return this.fallback.getPaymentById(id);
    if (!data) return null;
    return this.mapPaymentRow(data as Record<string, unknown>);
  }

  async getPaymentByMpId(mpPaymentId: string): Promise<PaymentRecord | null> {
    const { data, error } = await this.client
      .from('payments')
      .select('*')
      .eq('mp_payment_id', mpPaymentId)
      .maybeSingle();

    if (error) return this.fallback.getPaymentByMpId(mpPaymentId);
    if (!data) return null;
    return this.mapPaymentRow(data as Record<string, unknown>);
  }

  async grantPaidPlanAccess(
    accountKey: string,
    email: string,
    planChoice: 'pro_monthly' | 'pro_yearly' | 'pix_single'
  ): Promise<AccountRecord> {
    const cleanEmail = email.trim().toLowerCase();
    const existing = await this.getOrCreateAccount(accountKey, cleanEmail);
    const nowMs = Date.now();

    const updatePayload: Record<string, unknown> = {
      email: existing.email ?? cleanEmail,
    };

    if (planChoice === 'pro_monthly' || planChoice === 'pro_yearly') {
      const days = planChoice === 'pro_yearly' ? 365 : 30;
      const baseMs = Math.max(
        nowMs,
        existing.proEndsAt ? new Date(existing.proEndsAt).getTime() : 0
      );
      updatePayload.plan = 'pro';
      updatePayload.pro_ends_at = new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString();
    } else {
      const baseMs = Math.max(
        nowMs,
        existing.pixPassUntil ? new Date(existing.pixPassUntil).getTime() : 0
      );
      updatePayload.pix_pass_until = new Date(baseMs + 24 * 60 * 60 * 1000).toISOString();
    }

    const { data: updated, error } = await this.client
      .from('accounts')
      .update(updatePayload)
      .eq('account_key', accountKey)
      .select('*')
      .single();

    if (error || !updated) {
      return this.fallback.grantPaidPlanAccess(accountKey, cleanEmail, planChoice);
    }
    return this.mapAccountRow(updated as Record<string, unknown>);
  }

  async listCatalogProducts(category?: string): Promise<CatalogProductRecord[]> {
    let query = this.client
      .from('catalog_products')
      .select('*')
      .order('name', { ascending: true });
    if (category && category !== 'Todos') {
      query = query.eq('category', category);
    }
    const { data, error } = await query.limit(500);
    if (error) return this.fallback.listCatalogProducts(category);

    return (data ?? []).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      unit: String(row.unit),
      category: String(row.category),
      listLine: String(row.list_line),
      searchQuery: String(row.search_query),
      imageUrl: (row.image_url as string | null) ?? null,
      minPriceCents:
        row.min_price_cents !== null && row.min_price_cents !== undefined
          ? Number(row.min_price_cents)
          : null,
      maxPriceCents:
        row.max_price_cents !== null && row.max_price_cents !== undefined
          ? Number(row.max_price_cents)
          : null,
      bestStoreName: (row.best_store_name as string | null) ?? null,
      sampleBrand: (row.sample_brand as string | null) ?? null,
      sampleName: (row.sample_name as string | null) ?? null,
      unitPriceLabel: (row.unit_price_label as string | null) ?? null,
      discountPercent:
        row.discount_percent !== null && row.discount_percent !== undefined
          ? Number(row.discount_percent)
          : null,
      availableStores: Array.isArray(row.available_stores)
        ? (row.available_stores as string[])
        : [],
      syncedAt: String(row.synced_at ?? new Date().toISOString()),
    }));
  }

  async upsertCatalogProducts(records: CatalogProductRecord[]): Promise<void> {
    if (records.length === 0) return;
    await this.fallback.upsertCatalogProducts(records);

    const rows = records.map((r) => ({
      id: r.id,
      name: r.name,
      unit: r.unit,
      category: r.category,
      list_line: r.listLine,
      search_query: r.searchQuery,
      image_url: r.imageUrl,
      min_price_cents: r.minPriceCents,
      max_price_cents: r.maxPriceCents,
      best_store_name: r.bestStoreName,
      sample_brand: r.sampleBrand,
      sample_name: r.sampleName,
      unit_price_label: r.unitPriceLabel,
      discount_percent: r.discountPercent,
      available_stores: r.availableStores,
      synced_at: r.syncedAt,
    }));

    for (let i = 0; i < rows.length; i += 50) {
      const chunk = rows.slice(i, i + 50);
      await this.client.from('catalog_products').upsert(chunk, { onConflict: 'id' });
    }
  }

  async getAdminDashboardMetrics(): Promise<AdminDashboardMetrics> {
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    const todayIso = startOfToday.toISOString();
    const d7Iso = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
    const d30Iso = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();

    const [
      visitsResRaw,
      accountsRes,
      comparisonsRes,
      cartClicksRes,
      intentsRes,
      reviewsRes,
      supportRes,
      feedbackRes,
      paymentsRes,
    ] = await Promise.all([
      this.client
        .from('page_visits')
        .select('created_at, path, referrer, utm_source, utm_medium, utm_campaign, utm_content')
        .gte('created_at', d30Iso)
        .limit(5000),
      this.client
        .from('accounts')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500),
      this.client
        .from('comparisons')
        .select('id, cep, result_json, created_at')
        .order('created_at', { ascending: false })
        .limit(200),
      this.client.from('cart_links').select('clicks').limit(1000),
      this.client
        .from('upgrade_intents')
        .select('email, plan_choice, estimated_savings_cents, created_at')
        .order('created_at', { ascending: false })
        .limit(200),
      this.client
        .from('site_reviews')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
      this.client
        .from('support_messages')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
      this.client
        .from('match_feedback')
        .select('raw_text, store_id, wrong_sku, created_at')
        .order('created_at', { ascending: false })
        .limit(50),
      this.client
        .from('payments')
        .select('id, email, plan_choice, amount_cents, payment_method, status, created_at, paid_at')
        .order('created_at', { ascending: false })
        .limit(200),
    ]);

    let visitsData: Array<Record<string, unknown>> = (visitsResRaw.data ?? []) as Array<
      Record<string, unknown>
    >;
    let visitsError = visitsResRaw.error;
    if (visitsError) {
      // Fallback caso a migration 007 ainda não tenha criado colunas utm_*
      const fallbackVisitsRes = await this.client
        .from('page_visits')
        .select('created_at, path, referrer')
        .gte('created_at', d30Iso)
        .limit(5000);
      if (!fallbackVisitsRes.error) {
        visitsData = (fallbackVisitsRes.data ?? []) as Array<Record<string, unknown>>;
        visitsError = null;
      } else {
        visitsError = fallbackVisitsRes.error;
      }
    }

    const visitsTotalRes = await this.client
      .from('page_visits')
      .select('id', { count: 'exact', head: true });

    const errors: string[] = [];
    if (visitsError) errors.push(`page_visits: ${visitsError.message}`);
    if (accountsRes.error) errors.push(`accounts: ${accountsRes.error.message}`);
    if (comparisonsRes.error) errors.push(`comparisons: ${comparisonsRes.error.message}`);
    if (cartClicksRes.error) errors.push(`cart_links: ${cartClicksRes.error.message}`);
    if (intentsRes.error) errors.push(`upgrade_intents: ${intentsRes.error.message}`);
    if (reviewsRes.error) errors.push(`site_reviews: ${reviewsRes.error.message}`);
    if (supportRes.error) errors.push(`support_messages: ${supportRes.error.message}`);
    if (feedbackRes.error) errors.push(`match_feedback: ${feedbackRes.error.message}`);
    if (paymentsRes.error) errors.push(`payments: ${paymentsRes.error.message}`);

    const visitRows = visitsData;
    const accountsArr = (accountsRes.data ?? []).map((r) =>
      this.mapAccountRow(r as Record<string, unknown>)
    );

    let trial = 0;
    let free = 0;
    let pro = 0;
    let activePixPass = 0;
    for (const acc of accountsArr) {
      const trialActive = acc.trialEndsAt && new Date(acc.trialEndsAt).getTime() > now;
      const pixActive = acc.pixPassUntil && new Date(acc.pixPassUntil).getTime() > now;
      if (pixActive) activePixPass += 1;
      if (acc.plan === 'pro') pro += 1;
      else if (trialActive) trial += 1;
      else free += 1;
    }

    const compRows = (comparisonsRes.data ?? []).map((row) => {
      const json = (row.result_json ?? {}) as Partial<ComparisonResponse>;
      return {
        id: String(row.id),
        cep: String(row.cep ?? ''),
        itemCount: Array.isArray(json.items) ? json.items.length : 0,
        cheapestStoreName: json.stores?.[0]?.storeName ?? 'Mercado',
        savingsCents: Number(json.savingsCents ?? 0),
        createdAt: String(row.created_at),
      };
    });

    const compTotalRes = await this.client
      .from('comparisons')
      .select('id', { count: 'exact', head: true });

    const intentRows = (intentsRes.data ?? []).map((r) => ({
      email: (r.email as string | null) ?? null,
      planChoice: String(r.plan_choice),
      estimatedSavingsCents: Number(r.estimated_savings_cents ?? 0),
      createdAt: String(r.created_at),
    }));
    const byPlanIntents: Record<string, number> = {};
    for (const u of intentRows) {
      byPlanIntents[u.planChoice] = (byPlanIntents[u.planChoice] ?? 0) + 1;
    }

    const reviewRows = (reviewsRes.data ?? []).map((r) =>
      this.mapReviewRow(r as Record<string, unknown>)
    );
    const reviewSum = reviewRows.reduce((s, r) => s + r.rating, 0);

    const supportRows = (supportRes.data ?? []).map((r) =>
      this.mapSupportRow(r as Record<string, unknown>)
    );

    const paymentRows = (paymentsRes.data ?? []).map((p) => ({
      id: String(p.id),
      email: String(p.email),
      planChoice: String(p.plan_choice),
      amountCents: Number(p.amount_cents ?? 0),
      paymentMethod: (p.payment_method as string | null) ?? null,
      status: String(p.status ?? 'pending'),
      createdAt: String(p.created_at),
      paidAt: (p.paid_at as string | null) ?? null,
    }));

    return {
      generatedAt: new Date().toISOString(),
      diagnostics: { storage: 'supabase', errors },
      visits: {
        today: visitRows.filter((v) => String(v.created_at) >= todayIso).length,
        last7Days: visitRows.filter((v) => String(v.created_at) >= d7Iso).length,
        last30Days: visitRows.length,
        total: Number(visitsTotalRes.count ?? visitRows.length),
      },
      trafficSources: buildTrafficSources(
        visitRows.map((v) => ({
          path: String(v.path ?? '/'),
          referrer: (v.referrer as string | null) ?? null,
          utmSource: (v.utm_source as string | null) ?? null,
          utmMedium: (v.utm_medium as string | null) ?? null,
          utmCampaign: (v.utm_campaign as string | null) ?? null,
          utmContent: (v.utm_content as string | null) ?? null,
          createdAt: String(v.created_at),
        }))
      ),
      accounts: {
        total: accountsArr.length,
        verifiedEmails: accountsArr.filter((a) => Boolean(a.emailVerifiedAt)).length,
        marketingOptIn: accountsArr.filter((a) => a.marketingOptIn).length,
        byPlan: { trial, free, pro, activePixPass },
        recent: accountsArr.slice(0, 25),
      },
      comparisons: {
        total: Number(compTotalRes.count ?? compRows.length),
        today: compRows.filter((c) => c.createdAt >= todayIso).length,
        last7Days: compRows.filter((c) => c.createdAt >= d7Iso).length,
        totalSavingsCents: compRows.reduce((s, c) => s + c.savingsCents, 0),
        cartLinkClicks: (cartClicksRes.data ?? []).reduce(
          (s, c) => s + Number(c.clicks ?? 0),
          0
        ),
        recent: compRows.slice(0, 25),
      },
      upgradeIntents: {
        total: intentRows.length,
        byPlan: byPlanIntents,
        recent: intentRows.slice(0, 25),
      },
      reviews: {
        total: reviewRows.length,
        averageRating:
          reviewRows.length > 0 ? Math.round((reviewSum / reviewRows.length) * 10) / 10 : 0,
        list: reviewRows.slice(0, 50),
      },
      support: {
        openCount: supportRows.filter((m) => m.status === 'open').length,
        total: supportRows.length,
        list: supportRows.slice(0, 50),
      },
      feedbacks: (feedbackRes.data ?? []).map((f) => ({
        rawText: String(f.raw_text),
        storeId: String(f.store_id),
        wrongSku: String(f.wrong_sku),
        createdAt: String(f.created_at),
      })),
      payments: {
        total: paymentRows.length,
        approvedCount: paymentRows.filter((p) => p.status === 'approved').length,
        pendingCount: paymentRows.filter(
          (p) => p.status === 'pending' || p.status === 'in_process'
        ).length,
        totalRevenueCents: paymentRows
          .filter((p) => p.status === 'approved')
          .reduce((s, p) => s + p.amountCents, 0),
        recent: paymentRows.slice(0, 25),
      },
    };
  }
}

export function createRepository(
  url = process.env.SUPABASE_URL,
  serviceKey = process.env.SUPABASE_SERVICE_KEY ?? process.env.SUPABASE_SECRET_KEY
): Repository {
  if (url && serviceKey) {
    return new SupabaseRepository(url, serviceKey);
  }
  return new InMemoryRepository();
}
