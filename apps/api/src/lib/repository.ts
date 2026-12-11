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
  totalSavedCents: number;
  comparisonsCount: number;
  emailVerifiedAt: string | null;
  marketingOptIn: boolean;
  marketingOptInAt: string | null;
  unsubscribeToken: string | null;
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
}

function generateShortCode(): string {
  return randomBytes(4).toString('base64url').slice(0, 6);
}

/** Repositório em memória completo para desenvolvimento e testes sem infraestrutura externa. */
export class InMemoryRepository implements Repository {
  private readonly stores: StoreConfig[] = DEFAULT_STORES.map((s) => ({ ...s }));
  private readonly usersByPhone = new Map<string, UserRecord>();
  private readonly brandPrefs = new Map<string, Map<string, string>>();
  private readonly comparisons = new Map<string, ComparisonResponse>();
  private readonly cartLinks = new Map<string, CartLinkRecord>();
  private readonly feedbacks: FeedbackInput[] = [];
  private readonly lists: SavedListRecord[] = [];
  private readonly webhookIds = new Set<string>();
  private readonly accounts = new Map<string, AccountRecord>();
  private readonly monthlyUsage = new Map<string, number>();
  private readonly upgradeIntents: UpgradeIntentInput[] = [];
  private readonly authCodes: AuthCodeRecord[] = [];
  private readonly authSessions = new Map<string, AuthSessionRecord>();
  private readonly sentEmails = new Set<string>();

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

  async saveComparison(_cep: string, _rawText: string, result: ComparisonResponse): Promise<void> {
    this.comparisons.set(result.comparisonId, result);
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
    this.feedbacks.push(input);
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
    this.upgradeIntents.push(input);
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
    await this.client.from('comparisons').insert({
      id: result.comparisonId,
      user_id: userId ?? null,
      cep,
      raw_text: rawText,
      result_json: result,
    });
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
    await this.client.from('match_feedback').insert({
      user_id: input.userId ?? null,
      raw_text: input.rawText,
      store_id: input.storeId,
      wrong_sku: input.wrongSku,
      correct_sku: input.correctSku ?? null,
    });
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
      totalSavedCents: Number(row.total_saved_cents ?? 0),
      comparisonsCount: Number(row.comparisons_count ?? 0),
      emailVerifiedAt: (row.email_verified_at as string | null) ?? null,
      marketingOptIn: Boolean(row.marketing_opt_in ?? false),
      marketingOptInAt: (row.marketing_opt_in_at as string | null) ?? null,
      unsubscribeToken: (row.unsubscribe_token as string | null) ?? null,
    };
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
