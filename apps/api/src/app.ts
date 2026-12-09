import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { streamSSE } from 'hono/streaming';
import { z } from 'zod';
import { parseShoppingList } from '@cestavoa/parser';
import { createCache, type CacheStore } from './lib/cache.js';
import { createRepository, SupabaseRepository, type Repository } from './lib/repository.js';
import {
  compareShoppingList,
  searchBrandInComparison,
  swapBrandInComparison,
  type AdapterFactory,
} from './services/compare.js';
import {
  buildAccountStatus,
  checkComparisonQuota,
  getCurrentMonthKey,
  normalizeEmail,
  resolveAccountKeys,
} from './services/account.js';
import {
  formatComparisonWhatsAppMessage,
  verifyWebhookSignature,
} from './services/whatsapp.js';

export interface AppDependencies {
  repo?: Repository;
  cache?: CacheStore;
  adapterFactory?: AdapterFactory;
  publicBaseUrl?: string;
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

const trialSchema = z.object({
  email: z.string().email(),
});

const upgradeIntentSchema = z.object({
  email: z.string().email().optional(),
  planChoice: z.enum(['pro_monthly', 'pro_yearly', 'pix_single']),
  estimatedSavingsCents: z.number().int().min(0).optional(),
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

  const app = new Hono();
  app.use(
    '*',
    cors({
      origin: '*',
      allowHeaders: ['Content-Type', 'x-cestavoa-client', 'x-cestavoa-email'],
      allowMethods: ['GET', 'POST', 'OPTIONS'],
    })
  );

  const extractIdentity = (
    c: { req: { header: (name: string) => string | undefined } },
    fallbackUserId?: string,
    overrideEmail?: string
  ) =>
    resolveAccountKeys({
      email: overrideEmail ?? c.req.header('x-cestavoa-email'),
      clientId: c.req.header('x-cestavoa-client') ?? fallbackUserId,
      ip: c.req.header('x-forwarded-for') ?? c.req.header('x-real-ip'),
    });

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
    const identity = extractIdentity(c);
    const status = await buildAccountStatus(repo, identity);
    return c.json({ status });
  });

  app.post('/v1/account/trial', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = trialSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Informe um e-mail válido para ativar os 7 dias grátis.' }, 400);
    }

    const identity = extractIdentity(c);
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

    const identity = extractIdentity(c, undefined, parsed.data.email);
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

    const identity = extractIdentity(c, parsed.data.userId);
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

    const identity = extractIdentity(c, parsed.data.userId);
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
