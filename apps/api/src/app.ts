import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { streamSSE } from 'hono/streaming';
import { z } from 'zod';
import { parseShoppingList } from '@cestavoa/parser';
import { createCache, type CacheStore } from './lib/cache.js';
import { createRepository, SupabaseRepository, type Repository } from './lib/repository.js';
import {
  compareShoppingList,
  removeItemFromComparison,
  searchBrandInComparison,
  swapBrandInComparison,
  updateItemQuantityInComparison,
  type AdapterFactory,
} from './services/compare.js';
import {
  buildAccountStatus,
  checkComparisonQuota,
  generateOtpCode,
  getCurrentMonthKey,
  hashOtpCode,
  normalizeEmail,
  resolveAccountKeys,
} from './services/account.js';
import {
  buildOtpEmail,
  buildPaymentConfirmedEmail,
  buildSupportNotificationEmail,
  buildTrialWelcomeEmail,
  createResendEmailSender,
  type EmailSender,
} from './services/email.js';
import {
  createMercadoPagoGateway,
  PAYMENT_PLANS,
  translateMpStatusDetail,
  verifyMercadoPagoWebhookSignature,
  type MercadoPagoGateway,
  type MpPaymentResult,
  type PaymentPlanChoice,
} from './services/mercadopago.js';
import {
  createAdminToken,
  verifyAdminLogin,
  verifyAdminToken,
} from './services/adminAuth.js';
import { runEmailDripBatch } from './services/drip.js';
import { getShowcaseCatalog, syncShowcaseCatalog } from './services/showcase.js';
import {
  formatComparisonWhatsAppMessage,
  verifyWebhookSignature,
} from './services/whatsapp.js';

export interface AppDependencies {
  repo?: Repository;
  cache?: CacheStore;
  adapterFactory?: AdapterFactory;
  publicBaseUrl?: string;
  webBaseUrl?: string;
  cronSecret?: string;
  adminEmail?: string;
  adminPassword?: string;
  supportEmail?: string;
  googleReviewUrl?: string;
  emailSender?: EmailSender;
  mpGateway?: MercadoPagoGateway;
  mpWebhookSecret?: string;
  delayMs?: number;
  waAppSecret?: string;
  waVerifyToken?: string;
  waSender?: (to: string, body: string) => Promise<void>;
}

const parseBodySchema = z.object({
  rawText: z.string().min(1),
});

const matchBodySchema = z.object({
  rawText: z.string().min(1).optional(),
  items: z.array(z.any()).optional(),
  cep: z.string().min(8),
  userId: z.string().optional(),
  brandOverrides: z.record(z.string()).optional(),
  bypassCache: z.boolean().optional(),
});

const swapBrandSchema = z.object({
  comparisonId: z.string().uuid(),
  storeId: z.enum(['apoio', 'supernosso', 'atacadao', 'verdemar', 'villefort']),
  itemId: z.string().min(1),
  skuId: z.string().min(1),
  applyAllStores: z.boolean().optional(),
  userId: z.string().optional(),
});

const feedbackSchema = z.object({
  userId: z.string().optional(),
  rawText: z.string().min(1),
  storeId: z.enum(['apoio', 'supernosso', 'atacadao', 'verdemar', 'villefort']),
  wrongSku: z.string().min(1),
  correctSku: z.string().optional(),
});

const saveListSchema = z.object({
  userId: z.string().min(1),
  name: z.string().min(1),
  rawText: z.string().min(1),
});

const searchBrandSchema = z.object({
  comparisonId: z.string().uuid(),
  storeId: z.enum(['apoio', 'supernosso', 'atacadao', 'verdemar', 'villefort']),
  itemId: z.string().min(1),
  query: z.string().min(2).max(80),
});

const updateQuantitySchema = z.object({
  comparisonId: z.string().uuid(),
  itemId: z.string().min(1),
  quantity: z.number().int().min(0).max(50),
});

const removeItemSchema = z.object({
  comparisonId: z.string().uuid(),
  itemId: z.string().min(1),
});

const trialSchema = z.object({
  email: z.string().email(),
});

const upgradeIntentSchema = z.object({
  email: z.string().email().optional(),
  planChoice: z.enum(['pro_monthly', 'pro_yearly', 'pix_single']),
  estimatedSavingsCents: z.number().int().min(0).optional(),
});

const authRequestCodeSchema = z.object({
  email: z.string().email(),
  marketingOptIn: z.boolean().optional(),
  intent: z.enum(['trial', 'login']).optional(),
});

const authVerifyCodeSchema = z.object({
  email: z.string().email(),
  code: z.string().trim().regex(/^\d{6}$/),
  marketingOptIn: z.boolean().optional(),
});

const visitSchema = z.object({
  path: z.string().max(120).optional(),
  referrer: z.string().max(300).optional(),
  utmSource: z.string().trim().max(120).optional(),
  utmMedium: z.string().trim().max(120).optional(),
  utmCampaign: z.string().trim().max(120).optional(),
  utmContent: z.string().trim().max(120).optional(),
  utmTerm: z.string().trim().max(120).optional(),
});

const reviewCreateSchema = z.object({
  authorName: z.string().trim().max(60).optional(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
});

const supportCreateSchema = z.object({
  email: z.string().email(),
  name: z.string().trim().max(80).optional(),
  category: z.enum(['duvida', 'sugestao', 'reclamacao']).default('duvida'),
  message: z.string().trim().min(5).max(1500),
});

const adminLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const reviewToggleSchema = z.object({
  approved: z.boolean(),
});

const paymentProcessSchema = z.object({
  planChoice: z.enum(['pro_monthly', 'pro_yearly', 'pix_single']),
  email: z.string().email().optional(),
  formData: z.record(z.any()),
});

async function defaultWaSender(to: string, body: string): Promise<void> {
  const token = process.env.WA_TOKEN;
  const phoneId = process.env.WA_PHONE_ID;
  if (!token || !phoneId) return;

  await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body },
    }),
  });
}

export function createApp(deps: AppDependencies = {}) {
  const repo = deps.repo ?? createRepository();
  const cache = deps.cache ?? createCache();
  const waSender = deps.waSender ?? defaultWaSender;
  const emailSender = deps.emailSender ?? createResendEmailSender();
  const mpGateway = deps.mpGateway ?? createMercadoPagoGateway();
  const mpWebhookSecret = (deps.mpWebhookSecret ?? process.env.MP_WEBHOOK_SECRET ?? '').trim();
  const publicBase = (
    deps.publicBaseUrl ??
    process.env.PUBLIC_BASE_URL ??
    'http://localhost:3001'
  ).replace(/\/$/, '');
  const webBase = (
    deps.webBaseUrl ??
    process.env.WEB_BASE_URL ??
    'https://cestavoa.com.br'
  ).replace(/\/$/, '');

  const app = new Hono();
  app.use(
    '*',
    cors({
      origin: '*',
      allowHeaders: [
        'Content-Type',
        'x-cestavoa-client',
        'x-cestavoa-email',
        'x-cestavoa-session',
        'x-cron-secret',
        'x-admin-token',
      ],
      allowMethods: ['GET', 'POST', 'OPTIONS'],
    })
  );

  const extractIdentity = async (
    c: { req: { header: (name: string) => string | undefined } },
    fallbackUserId?: string,
    overrideEmail?: string
  ) => {
    const ip = c.req.header('x-forwarded-for') ?? c.req.header('x-real-ip');
    const sessionToken = c.req.header('x-cestavoa-session')?.trim();
    if (sessionToken) {
      const session = await repo.getAuthSession(sessionToken);
      if (session) {
        return resolveAccountKeys({ email: session.email, ip });
      }
    }
    return resolveAccountKeys({
      email: overrideEmail ?? c.req.header('x-cestavoa-email'),
      clientId: c.req.header('x-cestavoa-client') ?? fallbackUserId,
      ip,
    });
  };

  app.get('/health', async (c) => {
    const stores = await repo.getActiveStores();
    return c.json({
      ok: true,
      service: 'cestavoa-api',
      storage: repo instanceof SupabaseRepository ? 'supabase' : 'memory',
      activeStores: stores.map((s) => s.id),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/v1/catalog/showcase', async (c) => {
    const cep = c.req.query('cep') ?? '30130010';
    const category = c.req.query('category');
    const data = await getShowcaseCatalog({
      repo,
      cache,
      adapterFactory: deps.adapterFactory,
      cep,
      category,
    });
    return c.json(data);
  });

  app.post('/v1/lists/parse', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = parseBodySchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Envie { rawText } válido.' }, 400);
    }
    const items = parseShoppingList(parsed.data.rawText);
    return c.json({ items });
  });

  app.get('/v1/account/status', async (c) => {
    const identity = await extractIdentity(c);
    const status = await buildAccountStatus(repo, identity);
    return c.json({ status });
  });

  app.post('/v1/auth/request-code', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = authRequestCodeSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Informe um e-mail válido para receber o código.' }, 400);
    }

    const email = normalizeEmail(parsed.data.email);
    if (!email) {
      return c.json({ error: 'Informe um e-mail válido para receber o código.' }, 400);
    }

    const intent = parsed.data.intent ?? 'login';
    const existing = await repo.findAccountByEmail(email);
    const trialAlreadyUsed = Boolean(existing?.trialStartedAt);
    const alreadyRegistered = Boolean(
      existing && (existing.emailVerifiedAt || existing.trialStartedAt)
    );
    const nowMs = Date.now();
    const trialEndMs = existing?.trialEndsAt ? new Date(existing.trialEndsAt).getTime() : 0;
    const trialActive = trialEndMs > nowMs;
    const trialDaysRemaining = trialActive
      ? Math.max(1, Math.ceil((trialEndMs - nowMs) / (24 * 60 * 60 * 1000)))
      : 0;

    if (intent === 'trial' && (trialAlreadyUsed || alreadyRegistered)) {
      return c.json(
        {
          ok: false,
          code: 'ALREADY_REGISTERED',
          alreadyRegistered: true,
          trialAlreadyUsed,
          trialActive,
          trialDaysRemaining,
          error: trialActive
            ? `Você já tem cadastro com ${email} e seus 7 dias grátis ainda estão ativos (${trialDaysRemaining} ${
                trialDaysRemaining === 1 ? 'dia restante' : 'dias restantes'
              }). Solicite o código para entrar novamente na sua conta.`
            : `Você já tem cadastro com ${email}! Os 7 dias grátis só podem ser ativados uma vez por conta. Solicite o código para entrar novamente na sua conta.`,
        },
        409
      );
    }

    const code = generateOtpCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const marketingOptIn = Boolean(parsed.data.marketingOptIn);
    await repo.createAuthCode(email, hashOtpCode(email, code), marketingOptIn, expiresAt);

    const emailMode: 'login' | 'trial' =
      alreadyRegistered || intent === 'login' ? 'login' : 'trial';
    const okMessage = alreadyRegistered
      ? `Enviamos um código de login de 6 dígitos para ${email}.`
      : `Enviamos um código de 6 dígitos para ${email}.`;

    if (emailSender.isConfigured()) {
      const msg = {
        ...buildOtpEmail({ code, webBaseUrl: webBase, mode: emailMode }),
        to: email,
      };
      const sent = await emailSender.send(msg);
      if (!sent.ok) {
        return c.json(
          { error: `Não foi possível enviar o código para ${email}: ${sent.error ?? 'erro no provedor'}` },
          502
        );
      }
      return c.json({
        ok: true,
        delivery: 'email',
        alreadyRegistered,
        trialAlreadyUsed,
        message: okMessage,
      });
    }

    if (process.env.NODE_ENV === 'production') {
      return c.json(
        {
          error:
            'Envio de e-mail ainda não configurado no servidor (RESEND_API_KEY ausente).',
        },
        503
      );
    }

    return c.json({
      ok: true,
      delivery: 'dev_preview',
      alreadyRegistered,
      trialAlreadyUsed,
      devCode: code,
      message: 'Modo desenvolvimento sem RESEND_API_KEY: use o código de teste exibido.',
    });
  });

  app.post('/v1/auth/verify-code', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = authVerifyCodeSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Informe um e-mail válido e o código numérico de 6 dígitos.' }, 400);
    }

    const email = normalizeEmail(parsed.data.email);
    if (!email) {
      return c.json({ error: 'E-mail inválido.' }, 400);
    }

    const latest = await repo.getLatestActiveAuthCode(email);
    if (!latest) {
      return c.json({ error: 'Nenhum código ativo encontrado. Peça um novo código.' }, 400);
    }
    if (latest.attempts >= 5) {
      return c.json({ error: 'Muitas tentativas incorretas. Peça um novo código.' }, 400);
    }
    if (new Date(latest.expiresAt).getTime() <= Date.now()) {
      return c.json({ error: 'Código expirado. Peça um novo código.' }, 400);
    }

    const expectedHash = hashOtpCode(email, parsed.data.code);
    if (expectedHash !== latest.codeHash) {
      await repo.incrementAuthCodeAttempts(latest.id);
      return c.json({ error: 'Código incorreto. Confira o número enviado para o seu e-mail.' }, 400);
    }

    await repo.consumeAuthCode(latest.id);

    const anonIdentity = await extractIdentity(c);
    const fallbackKey = anonIdentity.accountKey.startsWith('email:')
      ? null
      : anonIdentity.accountKey;
    const effectiveOptIn = Boolean(parsed.data.marketingOptIn ?? latest.marketingOptIn);

    const { account, trialJustActivated, alreadyUsed } = await repo.markEmailVerifiedAndOptIn(
      email,
      effectiveOptIn,
      fallbackKey
    );

    const sessionExpiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
    const session = await repo.createAuthSession(account.accountKey, email, sessionExpiresAt);

    if (trialJustActivated && emailSender.isConfigured()) {
      const unsubscribeUrl = account.unsubscribeToken
        ? `${publicBase}/v1/email/unsubscribe?token=${encodeURIComponent(account.unsubscribeToken)}`
        : undefined;
      const welcome = {
        ...buildTrialWelcomeEmail({
          trialEndsAt: account.trialEndsAt,
          webBaseUrl: webBase,
          unsubscribeUrl,
          marketingOptIn: account.marketingOptIn,
        }),
        to: email,
      };
      const sent = await emailSender.send(welcome);
      if (sent.ok) {
        await repo.recordEmailSent(account.accountKey, email, 'trial_d0', sent.id ?? null);
      }
    }

    const nextIdentity = resolveAccountKeys({
      email,
      ip: c.req.header('x-forwarded-for') ?? c.req.header('x-real-ip'),
    });
    const status = await buildAccountStatus(repo, nextIdentity);

    return c.json({
      ok: true,
      sessionToken: session.token,
      status,
      trialJustActivated,
      alreadyUsed,
    });
  });

  app.post('/v1/auth/logout', async (c) => {
    const token = c.req.header('x-cestavoa-session')?.trim();
    if (token) {
      await repo.deleteAuthSession(token);
    }
    return c.json({ ok: true });
  });

  app.get('/v1/email/unsubscribe', async (c) => {
    const token = c.req.query('token')?.trim() ?? '';
    const ok = token ? await repo.unsubscribeByToken(token) : false;
    const title = ok ? 'Descadastro confirmado' : 'Link de descadastro inválido';
    const body = ok
      ? 'Você foi descadastrado dos avisos de ofertas e promoções do Cestavoa conforme a LGPD.'
      : 'Não encontramos este link de descadastro ou ele já expirou.';
    return c.html(
      `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${title} — cestavoa</title></head>` +
        `<body style="font-family:Arial,sans-serif;background:#FAF8F4;color:#1C1917;padding:40px 16px;">` +
        `<div style="max-width:480px;margin:0 auto;background:#FFFDF9;border:1px solid #E7E2D8;border-radius:16px;padding:24px;">` +
        `<h1 style="color:#14532D;font-size:20px;margin:0 0 12px;">${title}</h1>` +
        `<p style="font-size:14px;line-height:1.5;margin:0 0 18px;">${body}</p>` +
        `<a href="${webBase}" style="display:inline-block;background:#15803D;color:#fff;text-decoration:none;font-weight:700;font-size:13px;padding:10px 16px;border-radius:10px;">Voltar para o Cestavoa</a>` +
        `</div></body></html>`,
      ok ? 200 : 400
    );
  });

  // Suporte RFC 8058 One-Click Unsubscribe exigido por Gmail/Yahoo em cabeçalho List-Unsubscribe-Post
  app.post('/v1/email/unsubscribe', async (c) => {
    let token = c.req.query('token')?.trim() ?? '';
    if (!token) {
      const json = await c.req.json().catch(() => null) as { token?: string } | null;
      token = json?.token?.trim() ?? '';
    }
    const ok = token ? await repo.unsubscribeByToken(token) : false;
    return c.json({ ok }, ok ? 200 : 400);
  });

  app.post('/v1/cron/email-drip', async (c) => {
    const expectedSecret = (deps.cronSecret ?? process.env.CRON_SECRET ?? '').trim();
    if (!expectedSecret) {
      return c.json({ error: 'CRON_SECRET não configurado no servidor.' }, 503);
    }
    const provided = (
      c.req.header('x-cron-secret') ??
      c.req.query('secret') ??
      ''
    ).trim();
    if (provided !== expectedSecret) {
      return c.json({ error: 'Não autorizado.' }, 401);
    }

    const summary = await runEmailDripBatch({
      repo,
      emailSender,
      publicBaseUrl: publicBase,
      webBaseUrl: webBase,
      googleReviewUrl: deps.googleReviewUrl ?? process.env.GOOGLE_REVIEW_URL,
    });
    return c.json({ ok: true, ...summary });
  });

  app.post('/v1/analytics/visit', async (c) => {
    const json = await c.req.json().catch(() => ({}));
    const parsed = visitSchema.safeParse(json);
    const data = parsed.success ? parsed.data : {};
    await repo.recordPageVisit({
      path: data.path ?? '/',
      clientId: c.req.header('x-cestavoa-client') ?? null,
      referrer: data.referrer ?? null,
      utmSource: data.utmSource ?? null,
      utmMedium: data.utmMedium ?? null,
      utmCampaign: data.utmCampaign ?? null,
      utmContent: data.utmContent ?? null,
      utmTerm: data.utmTerm ?? null,
    });
    return c.json({ ok: true });
  });

  app.get('/v1/reviews', async (c) => {
    const out = await repo.listApprovedReviews(20);
    return c.json(out);
  });

  app.post('/v1/reviews', async (c) => {
    const identity = await extractIdentity(c);
    const status = await buildAccountStatus(repo, identity);
    if (!status.authenticated || !status.email) {
      return c.json({ error: 'Entre com seu e-mail para enviar uma avaliação.' }, 401);
    }

    const json = await c.req.json().catch(() => null);
    const parsed = reviewCreateSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Escolha uma nota de 1 a 5 estrelas.' }, 400);
    }

    const review = await repo.createSiteReview({
      accountKey: status.accountId,
      email: status.email,
      authorName: parsed.data.authorName ?? null,
      rating: parsed.data.rating,
      comment: parsed.data.comment ?? null,
    });
    return c.json({ ok: true, review }, 201);
  });

  app.post('/v1/support', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = supportCreateSchema.safeParse(json);
    if (!parsed.success) {
      return c.json(
        { error: 'Informe seu e-mail e uma mensagem (mínimo de 5 caracteres).' },
        400
      );
    }

    const identity = await extractIdentity(c, undefined, parsed.data.email);
    const created = await repo.createSupportMessage({
      accountKey: identity.accountKey,
      email: parsed.data.email,
      name: parsed.data.name ?? null,
      category: parsed.data.category,
      message: parsed.data.message,
    });

    const supportDest = (
      deps.supportEmail ??
      process.env.SUPPORT_EMAIL ??
      'cestavoa@gmail.com'
    ).trim();

    if (emailSender.isConfigured() && supportDest) {
      const msg = {
        ...buildSupportNotificationEmail({
          name: parsed.data.name ?? null,
          email: parsed.data.email,
          category: parsed.data.category,
          message: parsed.data.message,
          adminUrl: `${webBase}/admin`,
        }),
        to: supportDest,
      };
      await emailSender.send(msg).catch(() => undefined);
    }

    return c.json({
      ok: true,
      id: created.id,
      message: `Mensagem recebida! Responderemos no seu e-mail (${parsed.data.email}) e também pelo nosso painel.`,
    });
  });

  const adminOpts = {
    adminEmail: deps.adminEmail,
    adminPassword: deps.adminPassword,
  };

  app.post('/v1/admin/login', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = adminLoginSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Informe e-mail e senha de administrador.' }, 400);
    }

    const check = verifyAdminLogin(parsed.data.email, parsed.data.password, adminOpts);
    if (!check.ok) {
      if (!check.configured) {
        return c.json(
          { error: 'ADMIN_PASSWORD não configurada no servidor.' },
          503
        );
      }
      return c.json({ error: 'E-mail ou senha inválidos.' }, 401);
    }

    const token = createAdminToken(check.email, adminOpts);
    return c.json({ ok: true, token, email: check.email });
  });

  app.get('/v1/admin/dashboard', async (c) => {
    const token = c.req.header('x-admin-token')?.trim() ?? '';
    const verified = token ? verifyAdminToken(token, adminOpts) : null;
    if (!verified) {
      return c.json({ error: 'Sessão administrativa inválida ou expirada.' }, 401);
    }
    const metrics = await repo.getAdminDashboardMetrics();
    return c.json({ ok: true, adminEmail: verified.email, metrics });
  });

  app.post('/v1/admin/catalog/sync', async (c) => {
    const token = c.req.header('x-admin-token')?.trim() ?? '';
    const verified = token ? verifyAdminToken(token, adminOpts) : null;
    if (!verified) {
      return c.json({ error: 'Não autorizado.' }, 401);
    }
    const body = (await c.req.json().catch(() => ({}))) as {
      cep?: string;
      category?: string;
      force?: boolean;
    };
    const out = await syncShowcaseCatalog({
      repo,
      cache,
      adapterFactory: deps.adapterFactory,
      cep: body.cep,
      category: body.category,
      force: Boolean(body.force),
    });
    return c.json({
      ok: true,
      syncedCount: out.syncedCount,
      totalCount: out.records.length,
    });
  });

  app.post('/v1/admin/support/:id/resolve', async (c) => {
    const token = c.req.header('x-admin-token')?.trim() ?? '';
    const verified = token ? verifyAdminToken(token, adminOpts) : null;
    if (!verified) {
      return c.json({ error: 'Não autorizado.' }, 401);
    }
    const id = c.req.param('id');
    const ok = await repo.resolveSupportMessage(id);
    return c.json({ ok }, ok ? 200 : 404);
  });

  app.post('/v1/admin/reviews/:id/toggle', async (c) => {
    const token = c.req.header('x-admin-token')?.trim() ?? '';
    const verified = token ? verifyAdminToken(token, adminOpts) : null;
    if (!verified) {
      return c.json({ error: 'Não autorizado.' }, 401);
    }
    const json = await c.req.json().catch(() => null);
    const parsed = reviewToggleSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Informe { approved: boolean }.' }, 400);
    }
    const id = c.req.param('id');
    const ok = await repo.toggleReviewApproved(id, parsed.data.approved);
    return c.json({ ok }, ok ? 200 : 404);
  });

  app.post('/v1/account/trial', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = trialSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Informe um e-mail válido para ativar os 7 dias grátis.' }, 400);
    }

    const identity = await extractIdentity(c);
    const email = normalizeEmail(parsed.data.email);
    if (!email) {
      return c.json({ error: 'Informe um e-mail válido para ativar os 7 dias grátis.' }, 400);
    }

    const fallbackKey = identity.accountKey.startsWith('email:') ? null : identity.accountKey;
    const { alreadyUsed } = await repo.activateTrial(email, fallbackKey);
    const nextIdentity = resolveAccountKeys({ email, ip: c.req.header('x-forwarded-for') ?? c.req.header('x-real-ip') });
    const status = await buildAccountStatus(repo, nextIdentity);
    return c.json({ status, alreadyUsed });
  });

  app.post('/v1/account/upgrade-intent', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = upgradeIntentSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Dados inválidos para registrar interesse.' }, 400);
    }

    const identity = await extractIdentity(c, undefined, parsed.data.email);
    await repo.saveUpgradeIntent({
      accountKey: identity.accountKey,
      email: identity.email,
      planChoice: parsed.data.planChoice,
      estimatedSavingsCents: parsed.data.estimatedSavingsCents ?? 0,
    });
    const status = await buildAccountStatus(repo, identity);
    return c.json({
      ok: true,
      message:
        'Interesse registrado! Assim que liberarmos o pagamento Pix/cartão, enviaremos o acesso no seu e-mail.',
      status,
    });
  });

  async function finalizeApprovedPayment(paymentId: string, mpResult?: MpPaymentResult) {
    const updated = await repo.updatePaymentRecord(paymentId, {
      status: 'approved',
      statusDetail: mpResult?.statusDetail ?? 'accredited',
      paymentMethod: mpResult?.paymentMethodId ?? undefined,
      mpPaymentId: mpResult?.mpPaymentId || undefined,
      qrCode: mpResult?.qrCode ?? undefined,
      qrCodeBase64: mpResult?.qrCodeBase64 ?? undefined,
      ticketUrl: mpResult?.ticketUrl ?? undefined,
      paidAt: new Date().toISOString(),
    });
    const record = updated ?? (await repo.getPaymentById(paymentId));
    if (!record) return null;

    const choice = (
      record.planChoice === 'pro_yearly' || record.planChoice === 'pix_single'
        ? record.planChoice
        : 'pro_monthly'
    ) as PaymentPlanChoice;

    await repo.grantPaidPlanAccess(record.accountKey, record.email, choice);

    if (emailSender.isConfigured()) {
      const campaignKey = `payment_${record.id}`;
      const alreadySent = await repo.hasEmailBeenSent(record.accountKey, campaignKey);
      if (!alreadySent) {
        const planInfo = PAYMENT_PLANS[choice];
        const msg = {
          ...buildPaymentConfirmedEmail({
            planTitle: planInfo.title,
            amountCents: record.amountCents,
            webBaseUrl: webBase,
          }),
          to: record.email,
        };
        const sent = await emailSender.send(msg).catch(() => ({ ok: false as const }));
        if (sent.ok) {
          await repo.recordEmailSent(
            record.accountKey,
            record.email,
            campaignKey,
            'id' in sent ? (sent.id ?? null) : null
          );
        }
      }
    }

    return record;
  }

  app.get('/v1/payments/config', (c) => {
    return c.json({
      configured: mpGateway.isConfigured(),
      hasAccessToken: mpGateway.hasAccessToken(),
      publicKey: mpGateway.getPublicKey(),
      plans: Object.values(PAYMENT_PLANS),
    });
  });

  app.post('/v1/payments/process', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = paymentProcessSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Dados inválidos para processar o pagamento.' }, 400);
    }

    if (!mpGateway.hasAccessToken()) {
      return c.json(
        {
          error:
            'Gateway Mercado Pago ainda não configurado no servidor (MP_ACCESS_TOKEN ausente).',
        },
        503
      );
    }

    const identity = await extractIdentity(c, undefined, parsed.data.email);
    const rawForm = parsed.data.formData as {
      token?: string;
      issuer_id?: string | number;
      installments?: number | string;
      payment_method_id?: string;
      payer?: {
        email?: string;
        first_name?: string;
        last_name?: string;
        identification?: { type?: string; number?: string };
      };
    };

    const payerEmail = normalizeEmail(
      parsed.data.email ?? rawForm?.payer?.email ?? identity.email
    );
    if (!payerEmail) {
      return c.json(
        { error: 'Informe um e-mail válido para vincular seu acesso após o pagamento.' },
        400
      );
    }

    const plan = PAYMENT_PLANS[parsed.data.planChoice];
    const accountKey = `email:${payerEmail}`;
    await repo.getOrCreateAccount(accountKey, payerEmail);

    const paymentMethodId = String(rawForm.payment_method_id || 'pix').trim().toLowerCase();
    const localPayment = await repo.createPaymentRecord({
      accountKey,
      email: payerEmail,
      planChoice: plan.id,
      amountCents: plan.amountCents,
      paymentMethod: paymentMethodId,
    });

    try {
      const mpRes = await mpGateway.createPayment({
        externalReference: localPayment.id,
        amountCents: plan.amountCents,
        description: plan.title,
        payerEmail,
        paymentMethodId,
        token: rawForm.token ? String(rawForm.token) : undefined,
        installments: rawForm.installments ? Number(rawForm.installments) : 1,
        issuerId: rawForm.issuer_id !== undefined ? String(rawForm.issuer_id) : undefined,
        payerIdentification: rawForm.payer?.identification,
        payerFirstName: rawForm.payer?.first_name,
        payerLastName: rawForm.payer?.last_name,
        notificationUrl: `${publicBase}/v1/webhooks/mercadopago`,
      });

      await repo.updatePaymentRecord(localPayment.id, {
        mpPaymentId: mpRes.mpPaymentId,
        status: mpRes.status,
        statusDetail: mpRes.statusDetail,
        paymentMethod: mpRes.paymentMethodId ?? paymentMethodId,
        qrCode: mpRes.qrCode,
        qrCodeBase64: mpRes.qrCodeBase64,
        ticketUrl: mpRes.ticketUrl,
      });

      if (mpRes.status === 'approved') {
        await finalizeApprovedPayment(localPayment.id, mpRes);
        const nextIdentity = resolveAccountKeys({
          email: payerEmail,
          ip: c.req.header('x-forwarded-for') ?? c.req.header('x-real-ip'),
        });
        const accountStatus = await buildAccountStatus(repo, nextIdentity);
        return c.json({
          ok: true,
          paymentId: localPayment.id,
          mpPaymentId: mpRes.mpPaymentId,
          status: 'approved',
          statusDetail: mpRes.statusDetail,
          paymentMethod: mpRes.paymentMethodId ?? paymentMethodId,
          accountStatus,
        });
      }

      if (mpRes.status === 'rejected' || mpRes.status === 'cancelled') {
        return c.json(
          {
            ok: false,
            paymentId: localPayment.id,
            mpPaymentId: mpRes.mpPaymentId,
            status: mpRes.status,
            statusDetail: mpRes.statusDetail,
            error: translateMpStatusDetail(mpRes.statusDetail),
          },
          400
        );
      }

      return c.json({
        ok: true,
        paymentId: localPayment.id,
        mpPaymentId: mpRes.mpPaymentId,
        status: mpRes.status,
        statusDetail: mpRes.statusDetail,
        paymentMethod: mpRes.paymentMethodId ?? paymentMethodId,
        qrCode: mpRes.qrCode,
        qrCodeBase64: mpRes.qrCodeBase64,
        ticketUrl: mpRes.ticketUrl,
      });
    } catch (err) {
      await repo.updatePaymentRecord(localPayment.id, {
        status: 'error',
        statusDetail: (err as Error).message,
      });
      return c.json(
        {
          error: `Não foi possível processar o pagamento no Mercado Pago: ${(err as Error).message}`,
        },
        502
      );
    }
  });

  app.get('/v1/payments/:id/status', async (c) => {
    const id = c.req.param('id');
    let payment = await repo.getPaymentById(id);
    if (!payment) {
      return c.json({ error: 'Pagamento não encontrado.' }, 404);
    }

    if (payment.status !== 'approved' && payment.mpPaymentId && mpGateway.hasAccessToken()) {
      try {
        const mpRes = await mpGateway.getPayment(payment.mpPaymentId);
        if (mpRes.status === 'approved') {
          payment = (await finalizeApprovedPayment(payment.id, mpRes)) ?? payment;
        } else if (mpRes.status !== payment.status) {
          payment =
            (await repo.updatePaymentRecord(payment.id, {
              status: mpRes.status,
              statusDetail: mpRes.statusDetail,
              qrCode: mpRes.qrCode ?? payment.qrCode,
              qrCodeBase64: mpRes.qrCodeBase64 ?? payment.qrCodeBase64,
              ticketUrl: mpRes.ticketUrl ?? payment.ticketUrl,
            })) ?? payment;
        }
      } catch {
        // mantém último estado salvo se consulta externa falhar momentaneamente
      }
    }

    let accountStatus = null;
    if (payment.status === 'approved') {
      const nextIdentity = resolveAccountKeys({
        email: payment.email,
        ip: c.req.header('x-forwarded-for') ?? c.req.header('x-real-ip'),
      });
      accountStatus = await buildAccountStatus(repo, nextIdentity);
    }

    return c.json({
      ok: true,
      payment: {
        id: payment.id,
        email: payment.email,
        planChoice: payment.planChoice,
        amountCents: payment.amountCents,
        paymentMethod: payment.paymentMethod,
        status: payment.status,
        statusDetail: payment.statusDetail,
        qrCode: payment.qrCode,
        qrCodeBase64: payment.qrCodeBase64,
        ticketUrl: payment.ticketUrl,
        paidAt: payment.paidAt,
      },
      accountStatus,
    });
  });

  app.post('/v1/webhooks/mercadopago', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as {
      type?: string;
      topic?: string;
      action?: string;
      id?: string | number;
      data?: { id?: string | number };
    };

    const dataIdRaw =
      c.req.query('data.id') ??
      c.req.query('id') ??
      body?.data?.id ??
      body?.id;
    const dataId = dataIdRaw ? String(dataIdRaw).trim() : '';

    if (mpWebhookSecret) {
      const xSignature = c.req.header('x-signature') ?? '';
      const xRequestId = c.req.header('x-request-id') ?? '';
      const valid = verifyMercadoPagoWebhookSignature({
        xSignature,
        xRequestId,
        dataId,
        secret: mpWebhookSecret,
      });
      if (!valid) {
        return c.json({ error: 'Assinatura de webhook inválida.' }, 401);
      }
    }

    const topic = String(
      c.req.query('type') ?? c.req.query('topic') ?? body?.type ?? body?.topic ?? ''
    ).toLowerCase();
    if (!dataId || (topic && topic !== 'payment')) {
      return c.json({ ok: true, ignored: true });
    }

    if (!mpGateway.hasAccessToken()) {
      return c.json({ ok: true, ignored: true });
    }

    try {
      const mpRes = await mpGateway.getPayment(dataId);
      let payment = mpRes.externalReference
        ? await repo.getPaymentById(mpRes.externalReference)
        : null;
      if (!payment) {
        payment = await repo.getPaymentByMpId(mpRes.mpPaymentId);
      }
      if (!payment) {
        return c.json({ ok: true, matched: false });
      }

      if (mpRes.status === 'approved') {
        await finalizeApprovedPayment(payment.id, mpRes);
      } else {
        await repo.updatePaymentRecord(payment.id, {
          status: mpRes.status,
          statusDetail: mpRes.statusDetail,
        });
      }
      return c.json({ ok: true, paymentId: payment.id, status: mpRes.status });
    } catch {
      return c.json({ ok: false }, 502);
    }
  });

  app.post('/v1/match', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = matchBodySchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Dados inválidos para comparação.' }, 400);
    }

    const parsedItems =
      parsed.data.items && parsed.data.items.length > 0
        ? parsed.data.items
        : parseShoppingList(parsed.data.rawText ?? '');
    if (parsedItems.length === 0) {
      return c.json({ error: 'A lista está vazia. Envie pelo menos 1 item.' }, 400);
    }

    const identity = await extractIdentity(c, parsed.data.userId);
    const currentStatus = await buildAccountStatus(repo, identity);
    const quota = checkComparisonQuota(currentStatus, parsedItems.length);
    if (!quota.allowed) {
      return c.json(
        {
          code: 'QUOTA_EXCEEDED',
          reason: quota.reason,
          error: quota.message,
          status: currentStatus,
        },
        402
      );
    }

    try {
      const result = await compareShoppingList(
        { ...parsed.data, items: parsedItems },
        {
          repo,
          cache,
          adapterFactory: deps.adapterFactory,
          publicBaseUrl: deps.publicBaseUrl,
          delayMs: deps.delayMs,
        }
      );
      const monthKey = getCurrentMonthKey();
      await repo.recordComparisonUsage(identity.accountKey, monthKey, result.savingsCents);
      if (!identity.email && identity.ipKey && identity.ipKey !== identity.accountKey) {
        await repo.recordComparisonUsage(identity.ipKey, monthKey, 0);
      }
      result.accountStatus = await buildAccountStatus(repo, identity);
      return c.json(result);
    } catch (err) {
      return c.json({ error: (err as Error).message }, 400);
    }
  });

  app.post('/v1/match/stream', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = matchBodySchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Dados inválidos para comparação.' }, 400);
    }

    const parsedItems =
      parsed.data.items && parsed.data.items.length > 0
        ? parsed.data.items
        : parseShoppingList(parsed.data.rawText ?? '');
    if (parsedItems.length === 0) {
      return c.json({ error: 'A lista está vazia. Envie pelo menos 1 item.' }, 400);
    }

    const identity = await extractIdentity(c, parsed.data.userId);
    const currentStatus = await buildAccountStatus(repo, identity);
    const quota = checkComparisonQuota(currentStatus, parsedItems.length);
    if (!quota.allowed) {
      return c.json(
        {
          code: 'QUOTA_EXCEEDED',
          reason: quota.reason,
          error: quota.message,
          status: currentStatus,
        },
        402
      );
    }

    return streamSSE(c, async (stream) => {
      try {
        const result = await compareShoppingList(
          { ...parsed.data, items: parsedItems },
          {
            repo,
            cache,
            adapterFactory: deps.adapterFactory,
            publicBaseUrl: deps.publicBaseUrl,
            delayMs: deps.delayMs,
            onProgress: (ev) => {
              void stream.writeSSE({
                event: 'progress',
                data: JSON.stringify(ev),
              });
            },
          }
        );
        const monthKey = getCurrentMonthKey();
        await repo.recordComparisonUsage(identity.accountKey, monthKey, result.savingsCents);
        if (!identity.email && identity.ipKey && identity.ipKey !== identity.accountKey) {
          await repo.recordComparisonUsage(identity.ipKey, monthKey, 0);
        }
        result.accountStatus = await buildAccountStatus(repo, identity);
        await stream.writeSSE({
          event: 'result',
          data: JSON.stringify(result),
        });
      } catch (err) {
        await stream.writeSSE({
          event: 'error',
          data: JSON.stringify({ error: (err as Error).message }),
        });
      }
    });
  });

  app.post('/v1/match/search-brand', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = searchBrandSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Parâmetros inválidos para busca de marca.' }, 400);
    }

    try {
      const out = await searchBrandInComparison(parsed.data, {
        repo,
        cache,
        adapterFactory: deps.adapterFactory,
        publicBaseUrl: deps.publicBaseUrl,
        delayMs: deps.delayMs,
      });
      return c.json(out);
    } catch (err) {
      return c.json({ error: (err as Error).message }, 404);
    }
  });

  app.post('/v1/match/update-quantity', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = updateQuantitySchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Parâmetros inválidos para alterar quantidade.' }, 400);
    }

    try {
      const updated = await updateItemQuantityInComparison(parsed.data, {
        repo,
        cache,
        adapterFactory: deps.adapterFactory,
        publicBaseUrl: deps.publicBaseUrl,
        delayMs: deps.delayMs,
      });
      return c.json(updated);
    } catch (err) {
      return c.json({ error: (err as Error).message }, 404);
    }
  });

  app.post('/v1/match/remove-item', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = removeItemSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Parâmetros inválidos para remover item.' }, 400);
    }

    try {
      const updated = await removeItemFromComparison(parsed.data, {
        repo,
        cache,
        adapterFactory: deps.adapterFactory,
        publicBaseUrl: deps.publicBaseUrl,
        delayMs: deps.delayMs,
      });
      return c.json(updated);
    } catch (err) {
      return c.json({ error: (err as Error).message }, 404);
    }
  });

  app.post('/v1/match/swap-brand', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = swapBrandSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Parâmetros inválidos para troca de marca.' }, 400);
    }

    try {
      const updated = await swapBrandInComparison(parsed.data, {
        repo,
        cache,
        adapterFactory: deps.adapterFactory,
        publicBaseUrl: deps.publicBaseUrl,
        delayMs: deps.delayMs,
      });
      return c.json(updated);
    } catch (err) {
      return c.json({ error: (err as Error).message }, 404);
    }
  });

  app.post('/v1/cart/link', async (c) => {
    const json = await c.req.json().catch(() => null);
    const schema = z.object({
      comparisonId: z.string().uuid(),
      storeId: z.enum(['apoio', 'supernosso', 'atacadao', 'verdemar', 'villefort']),
      targetUrl: z.string().url(),
    });
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Dados inválidos para criar link.' }, 400);
    }
    const link = await repo.createCartLink(
      parsed.data.comparisonId,
      parsed.data.storeId,
      parsed.data.targetUrl
    );
    const base = (deps.publicBaseUrl ?? process.env.PUBLIC_BASE_URL ?? 'http://localhost:3001').replace(
      /\/$/,
      ''
    );
    return c.json({ code: link.code, shortUrl: `${base}/r/${link.code}`, targetUrl: link.targetUrl });
  });

  app.get('/r/:code', async (c) => {
    const code = c.req.param('code');
    const record = await repo.resolveAndCountCartLink(code);
    if (!record) {
      return c.json({ error: 'Link de carrinho não encontrado.' }, 404);
    }
    return c.redirect(record.targetUrl, 302);
  });

  app.get('/v1/lists', async (c) => {
    const userId = c.req.query('userId') ?? 'anonymous';
    const lists = await repo.getLists(userId);
    return c.json({ lists });
  });

  app.post('/v1/lists', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = saveListSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Informe userId, name e rawText.' }, 400);
    }
    const list = await repo.saveList(parsed.data.userId, parsed.data.name, parsed.data.rawText);
    return c.json({ list }, 201);
  });

  app.post('/v1/feedback', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = feedbackSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Dados de feedback inválidos.' }, 400);
    }
    await repo.saveFeedback(parsed.data);
    return c.json({ ok: true });
  });

  app.get('/v1/webhooks/whatsapp', (c) => {
    const mode = c.req.query('hub.mode');
    const token = c.req.query('hub.verify_token');
    const challenge = c.req.query('hub.challenge');
    const expectedToken = deps.waVerifyToken ?? process.env.WA_VERIFY_TOKEN ?? 'cestavoa-verify';

    if (mode === 'subscribe' && token === expectedToken && challenge) {
      return c.text(challenge, 200);
    }
    return c.text('Forbidden', 403);
  });

  app.post('/v1/webhooks/whatsapp', async (c) => {
    const rawBody = await c.req.text();
    const secret = deps.waAppSecret ?? process.env.WA_APP_SECRET;

    if (secret) {
      const sig = c.req.header('x-hub-signature-256');
      if (!verifyWebhookSignature(rawBody, sig, secret)) {
        return c.json({ error: 'Assinatura HMAC inválida.' }, 401);
      }
    }

    const payload = JSON.parse(rawBody) as {
      entry?: Array<{
        changes?: Array<{
          value?: {
            messages?: Array<{ id?: string; from?: string; type?: string; text?: { body?: string } }>;
          };
        }>;
      }>;
    };

    const messages =
      payload.entry?.flatMap((e) => e.changes ?? []).flatMap((ch) => ch.value?.messages ?? []) ?? [];

    for (const msg of messages) {
      if (!msg.id || !msg.from) continue;
      const isFresh = await repo.markWebhookProcessed(msg.id);
      if (!isFresh) continue;

      const text = msg.text?.body?.trim() ?? '';
      if (!text) continue;

      const user = await repo.getOrCreateUserByPhone(msg.from);
      const cepOnly = text.replace(/\D/g, '');
      if (cepOnly.length === 8 && /^\d{5}-?\d{3}$/.test(text)) {
        await repo.updateUserCep(user.id, cepOnly);
        await waSender(
          msg.from,
          `CEP ${cepOnly} salvo! Agora me envie sua lista de compras (um item por linha).`
        );
        continue;
      }

      if (!user.cep) {
        await waSender(
          msg.from,
          'Oi! Antes de comparar os mercados de BH, me envie seu CEP com 8 dígitos (ex.: 30130-010).'
        );
        continue;
      }

      const comparison = await compareShoppingList(
        { rawText: text, cep: user.cep, userId: user.id },
        {
          repo,
          cache,
          adapterFactory: deps.adapterFactory,
          publicBaseUrl: deps.publicBaseUrl,
          delayMs: deps.delayMs,
        }
      );
      await waSender(msg.from, formatComparisonWhatsAppMessage(comparison));
    }

    return c.json({ ok: true });
  });

  return app;
}
