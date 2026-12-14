# Como conectar sua API do Mercado Pago no Cestavoa (Pix + Cartões + Boleto)

O checkout seguro do Cestavoa (`/checkout`) usa o **Mercado Pago Payment Brick** oficial. Os dados de cartão nunca passam pelo nosso servidor e a confirmação de pagamento é validada por **HMAC-SHA256**.

---

## Passo 1 — Rodar a migration no Supabase

1. Abra o painel do **Supabase** → **SQL Editor**.
2. Cole e execute todo o conteúdo do arquivo [`infra/migrations/005_mercadopago_payments.sql`](../infra/migrations/005_mercadopago_payments.sql).
3. Isso cria a tabela `payments`, adiciona `pro_ends_at` em `accounts` e garante as permissões do `service_role`.

---

## Passo 2 — Pegar as chaves na sua conta Mercado Pago (CNPJ)

1. Acesse **Mercado Pago Developers**: <https://www.mercadopago.com.br/developers/panel/app>
2. Faça login com a conta da sua empresa no Mercado Pago (a mesma que já recebe seu Pix).
3. Clique em **Criar aplicação** (ou abra uma existente):
   - **Nome:** `Cestavoa`
   - **Tipo de pagamento:** **Pagamentos online**
   - **Qual solução você vai usar?** **Checkout Transparente / Checkout Bricks**
   - **URL do site:** `https://cestavoa.com.br`
4. No menu lateral da aplicação, entre em **Credenciais de produção** (ative a produção se ainda estiver em teste):
   - Copie a **Public Key** (`APP_USR-...`) → será `MP_PUBLIC_KEY`
   - Copie o **Access Token** (`APP_USR-...`) → será `MP_ACCESS_TOKEN`

---

## Passo 3 — Configurar o Webhook (liberação automática do Pix e Boleto)

1. Ainda no painel da sua aplicação no Mercado Pago, clique em **Webhooks** → **Configurar notificações**.
2. Em **URL de produção**, cole exatamente:
   ```
   https://api.cestavoa.com.br/v1/webhooks/mercadopago
   ```
3. Em **Eventos**, marque **`Pagamentos` (`payment`)**.
4. Clique em **Salvar** e copie a **Assinatura secreta** gerada na tela → será `MP_WEBHOOK_SECRET`.

---

## Passo 4 — Colocar as 3 variáveis no Render

No painel do **Render**, abra o Environment Group **`Cesta Voa variaveis`** (vinculado ao serviço `cestavoa-api`) e adicione:

| Variável | Valor |
| --- | --- |
| `MP_PUBLIC_KEY` | Sua **Public Key** de produção (`APP_USR-...`) |
| `MP_ACCESS_TOKEN` | Seu **Access Token** de produção (`APP_USR-...`) |
| `MP_WEBHOOK_SECRET` | Sua **Assinatura secreta** do Webhook |

Salve as alterações e faça **Manual Deploy** (ou push do código) no Render. Assim que subir, ao clicar em **Assinar Pro R$ 9,90/mês**, **Plano Anual R$ 79/ano** ou **Liberar compra por R$ 2,90 (Pix)**, o cliente abrirá `/checkout` já pronto para pagar com Pix na hora, cartão (Visa, Mastercard, Elo, Amex, Hipercard) ou boleto.
