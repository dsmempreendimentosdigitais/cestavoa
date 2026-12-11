# Configuração do Resend (E-mail de Login OTP, Boas-vindas e Régua CRM)

Este guia configura o envio automático de e-mails com seu domínio **`cestavoa.com.br`** no plano gratuito do **Resend** (até **3.000 e-mails/mês** e **100 e-mails/dia**, sem cartão de crédito).

---

## 1. Criar conta no Resend e cadastrar o domínio

1. Acesse [resend.com](https://resend.com) e crie sua conta (pode entrar com o GitHub ou com `cestavoa@gmail.com`).
2. No menu esquerdo, clique em **Domains** → **+ Add Domain**.
3. Preencha:
   - **Domain:** `cestavoa.com.br`
   - **Region:** escolha **South America (`sa-east-1` — São Paulo)** para entregar mais rápido no Brasil.
4. Clique em **Add Domain**. O Resend vai exibir uma tabela com **3 ou 4 registros DNS** (`DKIM`, `SPF` e `MX` no subdomínio `send`, além de `DMARC` opcional).

---

## 2. Adicionar os registros DNS no Registro.br

Entre no [registro.br](https://registro.br) → clique em **`cestavoa.com.br`** → **DNS → Configurar endereçamento → Configurar Zona DNS** e adicione **exatamente** os registros mostrados pelo Resend.

> **Atenção ao campo "Nome" no Registro.br:**
> O Registro.br já coloca `.cestavoa.com.br` automaticamente no final do campo Nome! Portanto, **NÃO** digite `.cestavoa.com.br` no campo da esquerda:
> - Se o Resend pedir `resend._domainkey.cestavoa.com.br`, no Registro.br digite apenas: **`resend._domainkey`**
> - Se o Resend pedir `send.cestavoa.com.br`, no Registro.br digite apenas: **`send`**
> - Se o Resend pedir `_dmarc.cestavoa.com.br`, digite apenas: **`_dmarc`**

| Tipo no Resend | Nome para colocar no Registro.br | Valor (Dados) |
| :--- | :--- | :--- |
| **`TXT`** (DKIM) | `resend._domainkey` | Copie o texto completo (`p=MIGfMA0G...`) do Resend |
| **`MX`** (SPF/Bounce) | `send` | Copie o destino mostrado pelo Resend (ex.: `feedback-smtp.sa-east-1.amazonses.com`) com prioridade `10` |
| **`TXT`** (SPF) | `send` | Copie o texto completo (`v=spf1 include:amazonses.com ~all`) do Resend |
| **`TXT`** (DMARC — opcional, recomendado) | `_dmarc` | `v=DMARC1; p=none;` |

Clique em **Salvar alterações** no Registro.br, aguarde 10 a 30 minutos e clique em **Verify DNS Records** no painel do Resend até ficar **Verified** em verde.

---

## 3. Gerar a API Key no Resend

1. No menu esquerdo do Resend, clique em **API Keys** → **+ Create API Key**.
2. Preencha:
   - **Name:** `cestavoa-api-prod`
   - **Permission:** `Sending access`
   - **Domain:** `cestavoa.com.br` *(ou `All Domains`)*
3. Copie a chave gerada (`re_...`) — ela só aparece uma vez.

---

## 4. Atualizar o banco no Supabase (Migration 003)

1. Abra seu projeto no **Supabase** → **SQL Editor**.
2. Cole e execute todo o conteúdo de **`infra/migrations/003_auth_and_email_crm.sql`** (ela cria as tabelas `auth_codes`, `auth_sessions`, `email_logs` e adiciona as colunas de verificação e opt-in LGPD em `accounts`).

---

## 5. Adicionar as variáveis no Render (`Cesta Voa variaveis`)

No painel do **Render** → menu esquerdo **Environment Groups** → abra **`Cesta Voa variaveis`** e adicione estas **4 variáveis**:

| Key | Value |
| :--- | :--- |
| `RESEND_API_KEY` | Sua chave **`re_...`** copiada do Resend |
| `EMAIL_FROM` | `Cestavoa <contato@cestavoa.com.br>` |
| `WEB_BASE_URL` | `https://cestavoa.com.br` |
| `CRON_SECRET` | Crie uma senha forte aleatória (ex.: `cestavoa-cron-2026-x9k2`) |

Depois de salvar, o Render reinicia o `cestavoa-api` automaticamente em cerca de 30 segundos.

---

## 6. Agendar a régua automática de e-mails (D3, D5, D7 e Semanal)

Para que o Cestavoa envie sozinho os e-mails do **Dia 3**, **Dia 5**, **Dia 7** e o **alerta semanal** para quem marcou opt-in:

1. Acesse [cron-job.org](https://cron-job.org) (gratuito) e crie uma conta.
2. Clique em **Create Cronjob**:
   - **Title:** `Cestavoa Régua CRM`
   - **URL:** `https://api.cestavoa.com.br/v1/cron/email-drip`
   - **Schedule:** todo dia às **09:00** (fuso `America/Sao_Paulo`)
3. Em **Advanced**:
   - **Request Method:** `POST`
   - **Headers → Add:**
     - **Key:** `x-cron-secret`
     - **Value:** o mesmo valor que você colocou em `CRON_SECRET` no Render
4. Salve e clique em **Test Run** para conferir resposta HTTP `200` com `{"ok":true,"checked":...,"sent":...}`.

---

## 7. Como testar ponta a ponta

1. Abra `https://cestavoa.com.br` (ou uma aba anônima), clique em **Ativar 7 dias grátis**.
2. Informe seu e-mail, mantenha a caixinha de alertas marcada e clique em **Enviar código →**.
3. Digite o código de 6 dígitos que chegou no seu e-mail.
4. Confira se chegou em seguida o e-mail **"Seus 7 dias grátis no Cestavoa estão ativos!"** e se no rodapé dele o link **Descadastrar em 1 clique** abre a confirmação LGPD.
