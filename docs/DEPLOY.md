# Guia de Deploy Oficial — `cestavoa.com.br`

Este guia coloca o Cestavoa no ar usando **Supabase** (banco de dados), **Render** ou **Railway** (API Node) e **Vercel** (frontend Next.js) no domínio `cestavoa.com.br`.

---

## 1. Subir o código no GitHub

Na raiz do projeto (`d:\ANTIGRAVITY PROJECTS\CESTAVOA`), inicialize o Git e envie para um repositório privado no GitHub:

```powershell
git init
git add .
git commit -m "Versao inicial Cestavoa (Fases A, B, C e preparo Fase D)"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/cestavoa.git
git push -u origin main
```

*(O `.gitignore` já evita enviar `node_modules`, `.env` e pastas de build.)*

---

## 2. Banco de dados no Supabase

1. Acesse [supabase.com](https://supabase.com), crie um projeto novo chamado `cestavoa` na região **South America (São Paulo — sa-east-1)**.
2. Abra **SQL Editor** e execute na ordem:
   - Todo o conteúdo de `infra/migrations/001_init.sql`
   - Todo o conteúdo de `infra/migrations/002_phase_c_accounts.sql`
3. Em **Project Settings → API** (ou **API Keys**), copie:
   - `Project URL` → será sua variável `SUPABASE_URL` (**use apenas a URL base** `https://<projeto>.supabase.co`, **sem** `/rest/v1/`)
   - **Secret key** (`sb_secret_...` — equivalente moderna à antiga `service_role`) → será sua variável `SUPABASE_SERVICE_KEY` *(nunca exponha essa chave no frontend; não é necessário usar a `sb_publishable_...` no backend)*

---

## 3. Subir a API (`api.cestavoa.com.br`) no Render ou Railway

A API usa `Dockerfile.api` (ou `render.yaml`) na raiz do repositório.

### Opção A — Render (mais direto via Blueprint)
1. Acesse [render.com](https://render.com) → **New → Blueprint** e selecione seu repositório `cestavoa`.
2. O Render detecta automaticamente o `render.yaml` (`cestavoa-api`).
3. Preencha as variáveis secretas:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_KEY`
   - `PUBLIC_BASE_URL=https://api.cestavoa.com.br`
   - *(Opcional)* `REDIS_URL` se quiser cache distribuído entre instâncias.
4. Após o primeiro deploy, vá em **Settings → Custom Domains** e adicione `api.cestavoa.com.br`.

### Opção B — Railway
1. Crie um projeto a partir do repositório GitHub apontando o Dockerfile para `Dockerfile.api`.
2. Configure as variáveis `HOST=0.0.0.0`, `PORT=3001`, `PUBLIC_BASE_URL=https://api.cestavoa.com.br`, `SUPABASE_URL` e `SUPABASE_SERVICE_KEY`.
3. Adicione o domínio customizado `api.cestavoa.com.br`.

---

## 4. Subir o Site (`cestavoa.com.br`) na Vercel

1. Acesse [vercel.com](https://vercel.com) → **Add New → Project** e importe o repositório `cestavoa`.
2. **Importante:** como o repositório é um monorepo, ajuste em **Configure Project**:
   - **Root Directory:** deixe na raiz `.` ou configure:
     - **Build Command:** `npm run build --workspace=@cestavoa/web`
     - **Output Directory:** `apps/web/.next`
     - *(Se definir Root Directory = `apps/web`, use Build Command `npm run build` e Output Directory `.next`, pois a web já é autocontida em `apps/web/package.json`.)*
3. Adicione a variável de ambiente:
   - `NEXT_PUBLIC_API_URL=https://api.cestavoa.com.br`
4. Em **Settings → Domains**, adicione `cestavoa.com.br` e `www.cestavoa.com.br`.

---

## 5. Apontar o DNS de `cestavoa.com.br`

No painel onde você registrou o domínio (Registro.br, Cloudflare, Hostinger, GoDaddy etc.), crie os registros:

| Tipo | Nome / Host | Valor |
| --- | --- | --- |
| `A` | `@` | `76.76.21.21` (ou o IP exibido pela Vercel) |
| `CNAME` | `www` | `cname.vercel-dns.com` |
| `CNAME` | `api` | endereço gerado pelo Render/Railway (ex.: `cestavoa-api.onrender.com`) |

---

## 6. Checklist rápido pós-deploy

1. Abrir `https://api.cestavoa.com.br/health` → deve responder `{"ok":true,"service":"cestavoa-api",...}`.
2. Abrir `https://cestavoa.com.br` → confirmar badge verde **`API ao vivo conectada`**.
3. Rodar uma lista de 6 itens para CEP `30130-010`, testar **`Outra marca?`**, conferir links curtos `https://api.cestavoa.com.br/r/...` abrindo o carrinho do mercado.
4. Testar o bloqueio de 11 itens no plano gratuito (HTTP `402` abrindo o modal), ativar **7 dias grátis** com e-mail e verificar no Supabase que a linha foi salva na tabela `accounts`.
5. Abrir `https://cestavoa.com.br/privacidade` e conferir a Política de Privacidade e LGPD.
