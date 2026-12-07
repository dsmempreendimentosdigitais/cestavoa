# cestavoa

> Do cardápio ao carrinho, no mercado mais barato de BH, em 60 segundos.

## Estrutura do Monorepo

- `packages/shared`: tipos e configuração das lojas de BH (Apoio Entrega, Super Nosso e Atacadão no MVP; Verdemar e Villefort previstos para v2).
- `packages/parser`: parser de listas de compras em português (linhas ou vírgulas).
- `packages/adapters`: adapter VTEX unificado (`intelligent-search` + fallback `catalog_system` + `checkoutBaseUrl`) e stub VipCommerce.
- `packages/matching`: motor de pontuação de produtos com memória de marca, penalidade de fardos e derivados não solicitados.
- `apps/api`: servidor HTTP (Hono) com comparador, troca de marca, links curtos `/r/:code` e webhook WhatsApp.
- `apps/workers`: health-check dos mercados via sondas.
- `apps/web`: landing page e comparador PWA em Next.js.
- `infra/migrations`: schema SQL (Postgres/Supabase + `pgvector`).

## Rodando localmente

```bash
npm install
npm run build
npm test

# Subir API (porta 3001) e Web (porta 3000)
npm run dev:api
npm run dev:web
```

Sem configurar Supabase ou Redis, a API roda automaticamente em modo de desenvolvimento com armazenamento e cache em memória.
