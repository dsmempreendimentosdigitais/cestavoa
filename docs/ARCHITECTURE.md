# Arquitetura Técnica — cestavoa (MVP)

## Visão Geral

Monorepo em TypeScript (`npm workspaces` / `pnpm`) com fluxo fim a fim em BH:

1. **Entrada (`packages/parser`)**: transforma texto livre em itens estruturados preservando quantidades, unidades e tamanhos solicitados (`5 caixas de leite`, `arroz 5kg`, `leite integral x6`).
2. **Adapters (`packages/adapters`)**:
   - `VtexAdapter`: atende **Apoio Entrega** (`catalog-system` com `O=OrderByScoreDESC`), **Super Nosso** (`intelligent-search` com fallback automático para `catalog-system`) e **Atacadão** (`intelligent-search` regionalizado + checkout em `https://secure.atacadao.com.br`).
   - Calcula `effectivePriceCents` considerando `measurementUnit === 'kg'` e `unitMultiplier` (ex.: Banana Prata 800g no Apoio).
3. **Matching (`packages/matching`)**: seleção otimista com penalização para fardos/kits/atacado e modificadores não pedidos (`condensado`, `em po`, `zero lactose`, etc.), bônus por marca preferida e alternativas deduplicadas por marca normalizada.
4. **API (`apps/api`)**: Hono + Node com cache (Redis ou fallback em memória, TTL 4 h), persistência (Supabase ou fallback em memória), link curto `/r/:code` (`302`), troca instantânea de marca e webhook WhatsApp Cloud API com validação HMAC `X-Hub-Signature-256` e deduplicação por `message_id`.
5. **Workers (`apps/workers`)**: sondas horárias (`leite integral`, `arroz 5kg`, `banana`) com alerta via webhook (`ALERT_WEBHOOK`).
6. **Web / PWA (`apps/web`)**: Next.js + Tailwind CSS com comparador interativo por CEP em BH, troca de marca em tempo real e fallback de demonstração quando a API local não estiver ligada.
