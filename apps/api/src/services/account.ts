import { createHash, randomInt } from 'node:crypto';
import type {
  AccountStatus,
  QuotaBlockReason,
} from '@cestavoa/shared';
import type { AccountRecord, Repository } from '../lib/repository.js';

export const FREE_MAX_ITEMS = 10;
export const FREE_COMPARISONS_PER_MONTH = 2;
export const TRIAL_DAYS = 7;

export function generateOtpCode(): string {
  return String(randomInt(100000, 1000000));
}

export function hashOtpCode(email: string, code: string): string {
  const cleanEmail = email.trim().toLowerCase();
  const cleanCode = code.trim();
  const pepper = process.env.AUTH_SECRET ?? process.env.SUPABASE_SERVICE_KEY ?? 'cestavoa-otp-v1';
  return createHash('sha256').update(`${cleanEmail}:${cleanCode}:${pepper}`).digest('hex');
}

export function getCurrentMonthKey(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function normalizeEmail(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  return trimmed;
}

export interface ResolvedIdentity {
  accountKey: string;
  email: string | null;
  ipKey: string | null;
}

export function resolveAccountKeys(input: {
  email?: string | null;
  clientId?: string | null;
  ip?: string | null;
}): ResolvedIdentity {
  const email = normalizeEmail(input.email);
  const cleanClient = input.clientId?.trim().slice(0, 80) || '';
  const cleanIp = input.ip?.split(',')[0]?.trim().slice(0, 64) || '';
  const ipKey = cleanIp ? `ip:${cleanIp}` : null;

  if (email) {
    return {
      accountKey: `email:${email}`,
      email,
      ipKey,
    };
  }
  if (cleanClient) {
    return {
      accountKey: `client:${cleanClient}`,
      email: null,
      ipKey,
    };
  }
  return {
    accountKey: ipKey ?? 'client:anonymous',
    email: null,
    ipKey: null,
  };
}

export function computeAccountStatusFromRecord(
  account: AccountRecord,
  comparisonsUsedThisMonth: number,
  monthKey: string,
  now = new Date()
): AccountStatus {
  const nowMs = now.getTime();
  const trialEndsMs = account.trialEndsAt ? new Date(account.trialEndsAt).getTime() : 0;
  const pixEndsMs = account.pixPassUntil ? new Date(account.pixPassUntil).getTime() : 0;
  const trialActive = trialEndsMs > nowMs;
  const pixActive = pixEndsMs > nowMs;
  const isPro =
    account.plan === 'pro' &&
    (!account.proEndsAt || new Date(account.proEndsAt).getTime() > nowMs);

  const trialDaysRemaining = trialActive
    ? Math.max(1, Math.ceil((trialEndsMs - nowMs) / (24 * 60 * 60 * 1000)))
    : 0;

  const resolvedPlan: AccountStatus['plan'] = isPro ? 'pro' : trialActive ? 'trial' : 'free';
  const hasFullAccess = isPro || trialActive || pixActive;

  return {
    accountId: account.accountKey,
    email: account.email,
    authenticated: Boolean(account.email),
    emailVerified: Boolean(account.emailVerifiedAt),
    marketingOptIn: Boolean(account.marketingOptIn),
    plan: resolvedPlan,
    trialUsed: Boolean(account.trialStartedAt),
    trialEndsAt: account.trialEndsAt,
    trialDaysRemaining,
    monthKey,
    comparisonsUsedThisMonth,
    freeComparisonsLimit: FREE_COMPARISONS_PER_MONTH,
    freeMaxItems: FREE_MAX_ITEMS,
    activePixPassUntil: pixActive ? account.pixPassUntil : null,
    hasFullAccess,
    totalSavedCents: account.totalSavedCents,
    comparisonsCount: account.comparisonsCount,
  };
}

export async function buildAccountStatus(
  repo: Repository,
  identity: ResolvedIdentity,
  now = new Date()
): Promise<AccountStatus> {
  const monthKey = getCurrentMonthKey(now);
  const account = await repo.getOrCreateAccount(identity.accountKey, identity.email);
  const usedPrimary = await repo.getMonthlyComparisonsUsed(identity.accountKey, monthKey);
  // Para visitantes anônimos, soma proteção secundária por IP contra limpeza de localStorage/aba anônima
  const usedIp =
    !identity.email && identity.ipKey && identity.ipKey !== identity.accountKey
      ? await repo.getMonthlyComparisonsUsed(identity.ipKey, monthKey)
      : 0;

  return computeAccountStatusFromRecord(
    account,
    Math.max(usedPrimary, usedIp),
    monthKey,
    now
  );
}

export function checkComparisonQuota(
  status: AccountStatus,
  itemCount: number
): { allowed: true } | { allowed: false; reason: QuotaBlockReason; message: string } {
  if (status.hasFullAccess) {
    return { allowed: true };
  }

  if (itemCount > FREE_MAX_ITEMS) {
    return {
      allowed: false,
      reason: 'ITEM_LIMIT',
      message:
        'Você pode adicionar até 10 itens no plano gratuito e fazer até 2 comparações por mês. Ative 7 dias grátis com acesso total, assine o Pro (R$ 9,90/mês) ou libere esta compra avulsa por R$ 2,90 no Pix.',
    };
  }

  if (status.comparisonsUsedThisMonth >= FREE_COMPARISONS_PER_MONTH) {
    return {
      allowed: false,
      reason: 'MONTHLY_LIMIT',
      message:
        'Você atingiu o limite de 2 comparações por mês do plano gratuito (até 10 itens por lista). Ative 7 dias grátis com acesso total, assine o Pro (R$ 9,90/mês) ou libere esta compra avulsa por R$ 2,90 no Pix.',
    };
  }

  return { allowed: true };
}
