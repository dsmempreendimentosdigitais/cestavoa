import { createHmac, timingSafeEqual } from 'node:crypto';
import type { ComparisonResponse, ProductCandidate } from '@cestavoa/shared';

function formatBrl(cents: number): string {
  return 'R$ ' + (cents / 100).toFixed(2).replace('.', ',');
}

/** Valida assinatura HMAC SHA-256 (X-Hub-Signature-256) enviada pela Meta. */
export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  appSecret: string
): boolean {
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const providedHex = signatureHeader.slice('sha256='.length);
  const expectedHex = createHmac('sha256', appSecret).update(rawBody, 'utf8').digest('hex');

  const a = Buffer.from(providedHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Formata o resumo comparativo para resposta no WhatsApp com cobertura, horário e CDC. */
export function formatComparisonWhatsAppMessage(comparison: ComparisonResponse): string {
  const best = comparison.stores[0];
  if (!best) {
    return 'Não encontramos produtos disponíveis para o seu CEP no momento.';
  }

  const time = new Date(comparison.quotedAt).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });

  const rankingLines = comparison.stores.map((s, idx) => {
    const coverage = s.sameCoverage ? '' : ` (${s.matchedCount}/${s.totalItems} itens)`;
    return `${idx + 1}º ${s.storeName}: ${formatBrl(s.totalCents)}${coverage}`;
  });

  const parts = [
    `Sua lista (${best.matchedCount}/${best.totalItems} itens) • CEP ${comparison.cep}:`,
    ...rankingLines,
  ];

  if (comparison.savingsCents > 0) {
    parts.push(`Economia: ${formatBrl(comparison.savingsCents)}`);
  }

  parts.push(`Abrir carrinho no ${best.storeName}: ${best.shortCartUrl}`);

  if (best.missing.length > 0) {
    parts.push(`Não achei: ${best.missing.map((m) => m.rawText).join(', ')}`);
  }

  if (best.lowConfidence.length > 0) {
    parts.push(`Confira: ${best.lowConfidence.map((m) => m.item.rawText).join(', ')}`);
  }

  parts.push(
    `Preços consultados às ${time}. Frete e pedido mínimo confirmados no checkout do mercado.`
  );

  return parts.join('\n');
}

/** Monta List Message da Meta Cloud API (máximo 10 opções; evita limite de 3 Reply Buttons). */
export function buildBrandSwapListMessage(
  to: string,
  itemLabel: string,
  alternatives: ProductCandidate[]
) {
  const rows = alternatives.slice(0, 10).map((alt) => ({
    id: `swap:${alt.skuId}`,
    title: (alt.brand || alt.name).slice(0, 24),
    description: `${formatBrl(alt.effectivePriceCents)} • ${alt.name}`.slice(0, 72),
  }));

  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'interactive',
    interactive: {
      type: 'list',
      body: {
        text: `Escolha a marca preferida para "${itemLabel}":`,
      },
      action: {
        button: 'Trocar marca',
        sections: [
          {
            title: 'Marcas disponíveis',
            rows,
          },
        ],
      },
    },
  };
}
