export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  headers?: Record<string, string>;
}

export interface EmailSendResult {
  ok: boolean;
  id?: string;
  error?: string;
}

export interface EmailSender {
  isConfigured(): boolean;
  send(msg: EmailMessage): Promise<EmailSendResult>;
}

export interface ResendSenderOptions {
  apiKey?: string;
  from?: string;
  replyTo?: string;
  fetchFn?: typeof fetch;
}

export function createResendEmailSender(options: ResendSenderOptions = {}): EmailSender {
  const apiKey = (options.apiKey ?? process.env.RESEND_API_KEY ?? '').trim();
  const from = (
    options.from ??
    process.env.EMAIL_FROM ??
    'Cestavoa <contato@cestavoa.com.br>'
  ).trim();
  const defaultReplyTo = (
    options.replyTo ??
    process.env.EMAIL_REPLY_TO ??
    'cestavoa@gmail.com'
  ).trim();
  const fetchFn = options.fetchFn ?? fetch;

  return {
    isConfigured() {
      return apiKey.length > 0;
    },
    async send(msg) {
      if (!apiKey) {
        return { ok: false, error: 'RESEND_API_KEY não configurada.' };
      }

      const replyTo = (msg.replyTo ?? defaultReplyTo).trim();
      const bodyPayload: Record<string, unknown> = {
        from,
        to: [msg.to],
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
      };
      if (replyTo) {
        bodyPayload.reply_to = replyTo;
      }
      if (msg.headers && Object.keys(msg.headers).length > 0) {
        bodyPayload.headers = msg.headers;
      }

      try {
        const res = await fetchFn('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(bodyPayload),
        });

        const payload = (await res.json().catch(() => ({}))) as {
          id?: string;
          message?: string;
        };

        if (!res.ok) {
          return {
            ok: false,
            error: payload.message ?? `Resend retornou HTTP ${res.status}`,
          };
        }

        return { ok: true, id: payload.id };
      } catch (err) {
        return { ok: false, error: (err as Error).message };
      }
    },
  };
}

function buildUnsubscribeHeaders(unsubscribeUrl?: string): Record<string, string> | undefined {
  if (!unsubscribeUrl) return undefined;
  return {
    'List-Unsubscribe': `<${unsubscribeUrl}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}

function brl(cents: number): string {
  return 'R$ ' + (Math.max(0, cents) / 100).toFixed(2).replace('.', ',');
}

function wrapEmailLayout(params: {
  title: string;
  preheader: string;
  bodyHtml: string;
  webBaseUrl: string;
  unsubscribeUrl?: string;
}): string {
  const unsubBlock = params.unsubscribeUrl
    ? `<p style="margin:12px 0 0;font-size:12px;color:#78716C;">
        Não quer mais receber dicas e promoções? <a href="${params.unsubscribeUrl}" style="color:#15803D;text-decoration:underline;">Descadastrar em 1 clique</a>.
      </p>`
    : '';

  let logoOrigin = 'https://cestavoa.com.br';
  try {
    logoOrigin = new URL(params.webBaseUrl).origin;
  } catch {
    // mantém domínio oficial
  }

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="utf-8" /><title>${params.title}</title></head>
<body style="margin:0;padding:0;background:#FAF8F4;font-family:Arial,Helvetica,sans-serif;color:#1C1917;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${params.preheader}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FAF8F4;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;background:#FFFDF9;border:1px solid #E7E2D8;border-radius:16px;padding:28px;">
          <tr>
            <td>
              <div style="font-size:20px;font-weight:800;color:#14532D;margin-bottom:16px;line-height:28px;">
                <img src="${logoOrigin}/logo-mark.png" alt="Cesta Voa" width="28" height="28" style="vertical-align:middle;margin-right:8px;border:0;" />cestavoa <span style="font-size:12px;font-weight:600;color:#15803D;">• Belo Horizonte</span>
              </div>
              ${params.bodyHtml}
              <hr style="border:none;border-top:1px solid #EFEAE0;margin:24px 0 16px;" />
              <p style="margin:0;font-size:12px;color:#78716C;">
                <a href="${params.webBaseUrl}" style="color:#15803D;font-weight:700;text-decoration:none;">cestavoa.com.br</a> — Compare Atacadão, Apoio Entrega e Super Nosso por CEP em BH.
              </p>
              ${unsubBlock}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildOtpEmail(params: {
  code: string;
  webBaseUrl: string;
  mode?: 'login' | 'trial';
}): EmailMessage {
  const isLogin = params.mode === 'login';
  const title = isLogin
    ? 'Seu código para entrar no Cestavoa'
    : 'Seu código de acesso no Cestavoa';
  const preheader = isLogin
    ? `Código ${params.code} para entrar novamente na sua conta Cestavoa.`
    : `Código ${params.code} para entrar e ativar seus 7 dias grátis.`;
  const heading = isLogin ? 'Código para entrar na sua conta' : 'Seu código de acesso no Cestavoa';
  const lead = isLogin
    ? 'Digite o código abaixo no site para entrar novamente na sua conta Cestavoa com seu plano e histórico salvos:'
    : 'Digite o código abaixo no site para confirmar seu e-mail, entrar na sua conta e liberar o seu acesso:';
  const subject = isLogin
    ? `Código para entrar no Cestavoa: ${params.code}`
    : `Código de acesso Cestavoa: ${params.code}`;
  const text = isLogin
    ? `Seu código para entrar na sua conta Cestavoa é: ${params.code} (válido por 15 minutos). Acesse ${params.webBaseUrl}`
    : `Seu código de acesso no Cestavoa é: ${params.code} (válido por 15 minutos). Acesse ${params.webBaseUrl}`;

  const html = wrapEmailLayout({
    title,
    preheader,
    webBaseUrl: params.webBaseUrl,
    bodyHtml: `
      <h1 style="margin:0 0 10px;font-size:20px;color:#1C1917;">${heading}</h1>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#44403C;">
        ${lead}
      </p>
      <div style="background:#ECFDF5;border:2px solid #15803D;border-radius:12px;padding:16px;text-align:center;margin-bottom:18px;">
        <span style="font-size:32px;font-weight:800;letter-spacing:6px;color:#14532D;font-family:monospace;">${params.code}</span>
      </div>
      <p style="margin:0;font-size:12px;color:#78716C;">
        Este código vale por 15 minutos. Se você não pediu este acesso, pode ignorar este e-mail.
      </p>
    `,
  });

  return {
    to: '',
    subject,
    html,
    text,
  };
}

export function buildTrialWelcomeEmail(params: {
  trialEndsAt: string | null;
  webBaseUrl: string;
  unsubscribeUrl?: string;
  marketingOptIn: boolean;
}): EmailMessage {
  const endDate = params.trialEndsAt
    ? new Date(params.trialEndsAt).toLocaleDateString('pt-BR')
    : 'em 7 dias';
  const html = wrapEmailLayout({
    title: 'Seus 7 dias grátis no Cestavoa estão ativos!',
    preheader: 'Listas sem limite de 10 itens, troca de marcas e divisão em 2 mercados liberados.',
    webBaseUrl: params.webBaseUrl,
    unsubscribeUrl: params.unsubscribeUrl,
    bodyHtml: `
      <h1 style="margin:0 0 10px;font-size:20px;color:#14532D;">Seus 7 dias grátis estão ativos!</h1>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.5;color:#44403C;">
        Bem-vindo ao <strong>Cestavoa</strong>! Você já está conectado com acesso total até <strong>${endDate}</strong>.
      </p>
      <ul style="margin:0 0 18px;padding-left:18px;font-size:14px;line-height:1.6;color:#44403C;">
        <li><strong>Listas completas sem limite:</strong> cole 30, 40 ou 60 itens do mês de uma vez.</li>
        <li><strong>Busca e troca de marca por item:</strong> escolha exatamente a marca que você prefere (ex.: Café 3 Corações, Itambé, Camil).</li>
        <li><strong>Dividir a compra em 2 mercados:</strong> descubra quando combinar 2 lojas economiza ainda mais com frete incluído.</li>
      </ul>
      <a href="${params.webBaseUrl}" style="display:inline-block;background:#15803D;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:10px;">
        Comparar minha compra agora →
      </a>
      ${
        params.marketingOptIn
          ? `<p style="margin:14px 0 0;font-size:12px;color:#78716C;">Você também receberá nossos avisos semanais de economia e promoções nos supermercados de BH.</p>`
          : ''
      }
    `,
  });

  return {
    to: '',
    subject: 'Acesso completo liberado no Cestavoa (7 dias)',
    html,
    text: `Acesso completo liberado no Cestavoa até ${endDate}. Compare sua compra completa em ${params.webBaseUrl}`,
    headers: buildUnsubscribeHeaders(params.unsubscribeUrl),
  };
}

export function buildTrialDay3Email(params: {
  totalSavedCents: number;
  webBaseUrl: string;
  unsubscribeUrl?: string;
}): EmailMessage {
  const savedLine =
    params.totalSavedCents > 0
      ? `Você já identificou <strong>${brl(params.totalSavedCents)}</strong> em economia nas suas simulações.`
      : 'Quem compara a compra completa da semana em BH costuma economizar entre R$ 40 e R$ 140 por carrinho.';

  const html = wrapEmailLayout({
    title: 'Dica rápida para economizar ainda mais no Cestavoa',
    preheader: 'Teste a divisão em 2 mercados e a busca por marca na sua próxima compra.',
    webBaseUrl: params.webBaseUrl,
    unsubscribeUrl: params.unsubscribeUrl,
    bodyHtml: `
      <h1 style="margin:0 0 10px;font-size:19px;color:#1C1917;">Já testou dividir a compra em 2 mercados?</h1>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.5;color:#44403C;">
        ${savedLine}
      </p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#44403C;">
        No fim da lista comparada, o Cestavoa calcula automaticamente se vale a pena dividir os itens entre dois mercados de BH (já descontando os dois fretes) e entrega os 2 carrinhos prontos para você abrir.
      </p>
      <a href="${params.webBaseUrl}" style="display:inline-block;background:#15803D;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:10px;">
        Testar na minha lista →
      </a>
    `,
  });

  return {
    to: '',
    subject: 'Dica Cestavoa: como economizar dividindo em 2 mercados',
    html,
    text: `Dica Cestavoa: teste dividir a compra em 2 mercados e buscar marcas específicas em ${params.webBaseUrl}`,
    headers: buildUnsubscribeHeaders(params.unsubscribeUrl),
  };
}

export function buildTrialDay5Email(params: {
  totalSavedCents: number;
  webBaseUrl: string;
  unsubscribeUrl?: string;
}): EmailMessage {
  const savedHighlight =
    params.totalSavedCents > 0
      ? `Até aqui você já encontrou <strong>${brl(params.totalSavedCents)}</strong> em economia.`
      : 'Aproveite os últimos dias de acesso total para comparar sua compra do mês completa.';

  const html = wrapEmailLayout({
    title: 'Faltam 2 dias para terminar seu acesso total no Cestavoa',
    preheader: 'Continue com listas ilimitadas por R$ 9,90/mês ou Pix R$ 2,90 avulso.',
    webBaseUrl: params.webBaseUrl,
    unsubscribeUrl: params.unsubscribeUrl,
    bodyHtml: `
      <h1 style="margin:0 0 10px;font-size:19px;color:#1C1917;">Faltam 2 dias de acesso total</h1>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.5;color:#44403C;">
        ${savedHighlight}
      </p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#44403C;">
        Após os 7 dias grátis, o plano gratuito continua disponível para listas de até <strong>10 itens</strong> (2 comparações/mês). Para listas maiores e divisão em 2 mercados, você pode escolher <strong>Pro por R$ 9,90/mês</strong> ou pagar <strong>R$ 2,90 no Pix</strong> só quando fizer compra grande.
      </p>
      <a href="${params.webBaseUrl}" style="display:inline-block;background:#EA580C;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:10px;">
        Fazer minha última comparação do teste →
      </a>
    `,
  });

  return {
    to: '',
    subject: 'Aviso Cestavoa: faltam 2 dias do seu período completo',
    html,
    text: `Faltam 2 dias de acesso total no Cestavoa. Aproveite sua última comparação completa em ${params.webBaseUrl}`,
    headers: buildUnsubscribeHeaders(params.unsubscribeUrl),
  };
}

export function buildTrialDay7Email(params: {
  totalSavedCents: number;
  webBaseUrl: string;
  unsubscribeUrl?: string;
}): EmailMessage {
  const roiLine =
    params.totalSavedCents > 0
      ? `Com o que você já economizou (<strong>${brl(params.totalSavedCents)}</strong>), o plano Pro se paga logo na primeira compra.`
      : 'Uma única compra comparada no mês costuma pagar o plano Pro várias vezes.';

  const html = wrapEmailLayout({
    title: 'Seu teste de 7 dias terminou — veja como continuar economizando',
    preheader: '10 itens seguem grátis, ou desbloqueie tudo por R$ 9,90/mês ou R$ 2,90 no Pix.',
    webBaseUrl: params.webBaseUrl,
    unsubscribeUrl: params.unsubscribeUrl,
    bodyHtml: `
      <h1 style="margin:0 0 10px;font-size:19px;color:#1C1917;">Seus 7 dias grátis chegaram ao fim</h1>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.5;color:#44403C;">
        ${roiLine}
      </p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#44403C;">
        Você segue com acesso gratuito para até <strong>10 itens por lista</strong> (até 2 comparações/mês), ou pode liberar suas compras grandes quando precisar com <strong>Pix de R$ 2,90</strong> ou <strong>Pro R$ 9,90/mês</strong>.
      </p>
      <a href="${params.webBaseUrl}" style="display:inline-block;background:#15803D;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:10px;">
        Acessar minha conta no Cestavoa →
      </a>
    `,
  });

  return {
    to: '',
    subject: 'Seu período completo no Cestavoa chegou ao fim',
    html,
    text: `Seu período completo de 7 dias terminou. Continue comparando (até 10 itens grátis ou Pro/Pix avulso) em ${params.webBaseUrl}`,
    headers: buildUnsubscribeHeaders(params.unsubscribeUrl),
  };
}

export function buildWeeklyPromoEmail(params: {
  totalSavedCents: number;
  webBaseUrl: string;
  unsubscribeUrl?: string;
}): EmailMessage {
  const savedMsg =
    params.totalSavedCents > 0
      ? `Economia acumulada registrada na sua conta: <strong>${brl(params.totalSavedCents)}</strong>.`
      : 'Os preços nos supermercados de BH mudam toda semana — vale recalcular sua lista antes de comprar.';

  const html = wrapEmailLayout({
    title: 'Hora de recalcular sua compra da semana em BH',
    preheader: 'Veja qual mercado está mais barato hoje no Atacadão, Apoio Entrega e Super Nosso.',
    webBaseUrl: params.webBaseUrl,
    unsubscribeUrl: params.unsubscribeUrl,
    bodyHtml: `
      <h1 style="margin:0 0 10px;font-size:19px;color:#14532D;">Preços novos nos mercados de BH esta semana</h1>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.5;color:#44403C;">
        ${savedMsg}
      </p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#44403C;">
        Abra sua lista salva no Cestavoa e compare em 1 clique onde sua compra da semana está saindo mais barata hoje (já com selos de promoção <strong>% OFF</strong> ao vivo).
      </p>
      <a href="${params.webBaseUrl}" style="display:inline-block;background:#15803D;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:10px;">
        Recalcular minha lista agora →
      </a>
    `,
  });

  return {
    to: '',
    subject: 'Preços atualizados nos mercados de BH esta semana',
    html,
    text: `Compare os preços atualizados da semana no Atacadão, Apoio Entrega e Super Nosso em ${params.webBaseUrl}`,
    headers: buildUnsubscribeHeaders(params.unsubscribeUrl),
  };
}

export function buildReviewRequestEmail(params: {
  totalSavedCents: number;
  webBaseUrl: string;
  googleReviewUrl?: string;
  unsubscribeUrl?: string;
}): EmailMessage {
  const savedInfo =
    params.totalSavedCents > 0
      ? `Você já identificou <strong>${brl(params.totalSavedCents)}</strong> em economia nas suas listas.`
      : 'Sua opinião ajuda outros moradores de BH a economizar toda semana no supermercado.';

  const googleBtn = params.googleReviewUrl
    ? `<a href="${params.googleReviewUrl}" style="display:inline-block;margin-left:8px;background:#FFFDF9;color:#14532D;border:1px solid #15803D;text-decoration:none;font-weight:700;font-size:13px;padding:11px 16px;border-radius:10px;">Avaliar no Google →</a>`
    : '';

  const html = wrapEmailLayout({
    title: 'Como foi sua experiência no Cestavoa?',
    preheader: 'Leva 15 segundos: dê sua nota em estrelas e conte o que podemos melhorar.',
    webBaseUrl: params.webBaseUrl,
    unsubscribeUrl: params.unsubscribeUrl,
    bodyHtml: `
      <h1 style="margin:0 0 10px;font-size:19px;color:#14532D;">O que você achou do Cestavoa?</h1>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.5;color:#44403C;">
        ${savedInfo}
      </p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#44403C;">
        Queremos saber sua opinião sincera: avalie o site com estrelas e deixe um comentário rápido para melhorar os preços e mercados de BH para você.
      </p>
      <div>
        <a href="${params.webBaseUrl}/#avaliar" style="display:inline-block;background:#15803D;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:10px;">
          Avaliar no site (5 estrelas) →
        </a>
        ${googleBtn}
      </div>
    `,
  });

  return {
    to: '',
    subject: 'Sua opinião sobre o Cestavoa (leva 15 segundos)',
    html,
    text: `O que achou do Cestavoa? Avalie com estrelas e comente em ${params.webBaseUrl}/#avaliar${
      params.googleReviewUrl ? ` ou no Google: ${params.googleReviewUrl}` : ''
    }`,
    headers: buildUnsubscribeHeaders(params.unsubscribeUrl),
  };
}

export function buildSupportNotificationEmail(params: {
  name: string | null;
  email: string;
  category: string;
  message: string;
  adminUrl: string;
}): EmailMessage {
  const catLabel =
    params.category === 'sugestao'
      ? 'Sugestão'
      : params.category === 'reclamacao'
        ? 'Reclamação'
        : 'Dúvida';
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const html = wrapEmailLayout({
    title: `[Suporte Cestavoa] ${catLabel} de ${params.email}`,
    preheader: `${catLabel} enviada pelo site cestavoa.com.br.`,
    webBaseUrl: params.adminUrl,
    bodyHtml: `
      <h1 style="margin:0 0 10px;font-size:18px;color:#14532D;">Nova mensagem pelo site (${catLabel})</h1>
      <p style="margin:0 0 8px;font-size:13px;color:#44403C;">
        <strong>Remetente:</strong> ${esc(params.name || 'Não informado')} &lt;${esc(params.email)}&gt;
      </p>
      <div style="background:#FAF8F4;border:1px solid #E7E2D8;border-radius:12px;padding:14px;margin:12px 0;font-size:14px;line-height:1.5;color:#1C1917;white-space:pre-wrap;">${esc(params.message)}</div>
      <a href="${params.adminUrl}" style="display:inline-block;background:#15803D;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:13px;padding:10px 16px;border-radius:10px;">
        Abrir Painel Administrativo →
      </a>
    `,
  });

  return {
    to: '',
    replyTo: params.email,
    subject: `[Cestavoa ${catLabel}] Mensagem de ${params.name || params.email}`,
    html,
    text: `Nova mensagem (${catLabel}) de ${params.name || 'Cliente'} <${params.email}>:\n\n${params.message}\n\nPainel: ${params.adminUrl}`,
  };
}

export function buildPaymentConfirmedEmail(params: {
  planTitle: string;
  amountCents: number;
  webBaseUrl: string;
}): EmailMessage {
  const html = wrapEmailLayout({
    title: `Pagamento confirmado — ${params.planTitle}`,
    preheader: `Recebemos seu pagamento de ${brl(params.amountCents)}. Seu acesso completo no Cestavoa já está liberado.`,
    webBaseUrl: params.webBaseUrl,
    bodyHtml: `
      <h1 style="margin:0 0 10px;font-size:20px;color:#14532D;">Pagamento confirmado!</h1>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.5;color:#44403C;">
        Recebemos seu pagamento via Mercado Pago e seu acesso no <strong>Cestavoa</strong> já está liberado automaticamente.
      </p>
      <div style="background:#ECFDF5;border:1px solid #BBF7D0;border-radius:12px;padding:14px;margin-bottom:18px;font-size:13px;color:#14532D;">
        <div><strong>Plano:</strong> ${params.planTitle}</div>
        <div style="margin-top:4px;"><strong>Valor pago:</strong> ${brl(params.amountCents)}</div>
      </div>
      <a href="${params.webBaseUrl}" style="display:inline-block;background:#15803D;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:10px;">
        Comparar minhas compras agora →
      </a>
    `,
  });

  return {
    to: '',
    subject: `Pagamento confirmado no Cestavoa: ${params.planTitle}`,
    html,
    text: `Pagamento confirmado (${params.planTitle} - ${brl(params.amountCents)}). Acesse ${params.webBaseUrl} para comparar suas compras sem limite.`,
  };
}
