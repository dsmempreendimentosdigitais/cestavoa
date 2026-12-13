import type { Repository } from '../lib/repository.js';
import {
  buildReviewRequestEmail,
  buildTrialDay3Email,
  buildTrialDay5Email,
  buildTrialDay7Email,
  buildWeeklyPromoEmail,
  type EmailMessage,
  type EmailSender,
} from './email.js';

export interface EmailDripDeps {
  repo: Repository;
  emailSender: EmailSender;
  publicBaseUrl: string;
  webBaseUrl: string;
  googleReviewUrl?: string;
  now?: Date;
}

export interface EmailDripSummary {
  checked: number;
  sent: number;
  skipped: number;
  errors: number;
  details: Array<{ email: string; campaignKey: string; status: 'sent' | 'error'; error?: string }>;
}

function getIsoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/** Dispara a régua automática de retenção (Dia 3, Dia 5, Dia 7) e semanal (para opt-in). */
export async function runEmailDripBatch(deps: EmailDripDeps): Promise<EmailDripSummary> {
  const now = deps.now ?? new Date();
  const accounts = await deps.repo.listVerifiedEmailAccounts();
  const publicBase = deps.publicBaseUrl.replace(/\/$/, '');
  const webBase = deps.webBaseUrl.replace(/\/$/, '');

  let sent = 0;
  let skipped = 0;
  let errors = 0;
  const details: EmailDripSummary['details'] = [];

  if (!deps.emailSender.isConfigured()) {
    return {
      checked: accounts.length,
      sent: 0,
      skipped: accounts.length,
      errors: 0,
      details: [],
    };
  }

  for (const acc of accounts) {
    if (!acc.email) {
      skipped += 1;
      continue;
    }

    const unsubscribeUrl = acc.unsubscribeToken
      ? `${publicBase}/v1/email/unsubscribe?token=${encodeURIComponent(acc.unsubscribeToken)}`
      : undefined;

    const candidates: Array<{ campaignKey: string; build: () => EmailMessage }> = [];

    if (acc.plan !== 'pro' && acc.trialStartedAt) {
      const daysSinceStart =
        (now.getTime() - new Date(acc.trialStartedAt).getTime()) / (24 * 60 * 60 * 1000);
      const trialEnded = acc.trialEndsAt ? now.getTime() >= new Date(acc.trialEndsAt).getTime() : false;

      if (trialEnded) {
        candidates.push({
          campaignKey: 'trial_d7',
          build: () =>
            buildTrialDay7Email({
              totalSavedCents: acc.totalSavedCents,
              webBaseUrl: webBase,
              unsubscribeUrl,
            }),
        });
      } else if (daysSinceStart >= 5) {
        candidates.push({
          campaignKey: 'trial_d5',
          build: () =>
            buildTrialDay5Email({
              totalSavedCents: acc.totalSavedCents,
              webBaseUrl: webBase,
              unsubscribeUrl,
            }),
        });
      } else if (daysSinceStart >= 3) {
        candidates.push({
          campaignKey: 'trial_d3',
          build: () =>
            buildTrialDay3Email({
              totalSavedCents: acc.totalSavedCents,
              webBaseUrl: webBase,
              unsubscribeUrl,
            }),
        });
      }
    }

    const verifiedMs = acc.emailVerifiedAt ? new Date(acc.emailVerifiedAt).getTime() : 0;
    const daysSinceVerified = verifiedMs > 0 ? (now.getTime() - verifiedMs) / (24 * 60 * 60 * 1000) : 0;
    if (daysSinceVerified >= 2 && acc.comparisonsCount >= 1) {
      candidates.push({
        campaignKey: 'review_request',
        build: () =>
          buildReviewRequestEmail({
            totalSavedCents: acc.totalSavedCents,
            webBaseUrl: webBase,
            googleReviewUrl: deps.googleReviewUrl,
            unsubscribeUrl,
          }),
      });
    }

    if (acc.marketingOptIn && daysSinceVerified >= 7) {
      const weekCampaign = `weekly_${getIsoWeekKey(now)}`;
      candidates.push({
        campaignKey: weekCampaign,
        build: () =>
          buildWeeklyPromoEmail({
            totalSavedCents: acc.totalSavedCents,
            webBaseUrl: webBase,
            unsubscribeUrl,
          }),
      });
    }

    let picked: { campaignKey: string; build: () => EmailMessage } | null = null;
    for (const c of candidates) {
      const already = await deps.repo.hasEmailBeenSent(acc.accountKey, c.campaignKey);
      if (!already) {
        picked = c;
        break;
      }
    }

    if (!picked) {
      skipped += 1;
      continue;
    }

    const msg = { ...picked.build(), to: acc.email };
    const result = await deps.emailSender.send(msg);
    if (result.ok) {
      await deps.repo.recordEmailSent(acc.accountKey, acc.email, picked.campaignKey, result.id ?? null);
      sent += 1;
      details.push({ email: acc.email, campaignKey: picked.campaignKey, status: 'sent' });
    } else {
      errors += 1;
      details.push({
        email: acc.email,
        campaignKey: picked.campaignKey,
        status: 'error',
        error: result.error,
      });
    }
  }

  return {
    checked: accounts.length,
    sent,
    skipped,
    errors,
    details,
  };
}
