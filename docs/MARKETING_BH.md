# Plano de Marketing, Google Avaliações e Pagamento — Cestavoa (BH)

---

## 1. Como colocar o Cestavoa no Google para receber avaliações (vale muito a pena!)

**Sim, vale muito a pena** — além de gerar prova social com estrelas amarelas quando alguém busca `"Cestavoa"` ou `"comparador de supermercados BH"` no Google, as avaliações reais aumentam a confiança de quem vem do Instagram/TikTok antes de colocar o e-mail ou pagar.

### Passo a passo (Google Perfil da Empresa)
1. Acesse [business.google.com](https://business.google.com) logado com **`cestavoa@gmail.com`**.
2. Clique em **Adicionar sua empresa ao Google**:
   - **Nome da empresa:** `Cestavoa — Comparador de Supermercados BH`
   - **Categoria:** `Empresa de software` *(ou `Serviço de comércio eletrônico`)*
   - **Você quer adicionar um local onde os clientes podem visitar?** Marque **Não** *(negócio 100% online)*.
   - **Onde você atende seus clientes?** Escolha **Belo Horizonte, MG** *(você pode incluir Contagem/Nova Lima se atender por CEP depois)*.
   - **Website:** `https://cestavoa.com.br`
   - **Contato:** `cestavoa@gmail.com` (e telefone comercial se desejar).
3. Conclua a verificação que o Google pedir (e-mail, vídeo curto ou código).
4. Depois de aprovado, abra o painel do Perfil da Empresa no Google e clique em **Solicitar avaliações** → copie o link curto (`https://g.page/r/.../review`).
5. Cole esse link nas variáveis:
   - Render (`Cesta Voa variaveis` da API): **`GOOGLE_REVIEW_URL`** = `https://g.page/r/.../review`
   - Render (`cestavoa` Web): **`NEXT_PUBLIC_GOOGLE_REVIEW_URL`** = `https://g.page/r/.../review`

Assim, tanto o botão após avaliar com 4–5 estrelas no site quanto o e-mail automático de avaliação levam direto para as avaliações no Google!

---

## 2. Plano de Marketing e Divulgação Profissional em BH (Primeiros 30 dias)

### Posicionamento central
> **"A mesma lista da semana em 3 mercados de BH: economia média de R$ 50 a R$ 150 em 60 segundos, já abrindo o carrinho pronto."**

### Semana 1 — Prova social + Primeiros 50 usuários em BH
- **Meta:** 50 cadastros verificados + 10 avaliações com estrelas (site + Google).
- **Ação 1 (Vídeos curtos Reels / TikTok / Shorts — 3x na semana):**
  - *Roteiro que mais viraliza:* gravar a tela do celular mostrando a compra real da semana (ex.: 20 itens fitness ou compra da família) dando R\$ 547 no mercado X e R\$ 389 no mercado Y, e mostrar o botão **"Abrir carrinho pronto"** preenchendo sozinho no site da loja.
  - Gancho nos primeiros 3 segundos: *"Testei a mesma lista de 25 itens em 3 mercados de BH e deu R\$ 158 de diferença."*
- **Ação 2 (Grupos locais de BH):**
  - Compartilhar comparativos reais (ex.: *"Lista básica de 10 itens no Buritis/Pampulha/Savassi hoje deu diferença de R\$ X"*) em grupos de moradores de bairro (Buritis, Castelo, Pampulha, Savassi, Gutierrez, Venda Nova), grupos de mães e condomínios.

### Semana 2 — Parcerias B2B2C em Belo Horizonte
- **Nutricionistas e Personal Trainers:** todo paciente recebe dieta + lista de compras. Ofereça um cupom/código ou **30% de comissão** por cada paciente que assinar o Pro (R\$ 9,90/mês).
- **Marmiteiras e pequenos restaurantes de BH:** fazem compra grande toda semana e o limite de 10 itens força naturalmente o uso do plano Pro (R\$ 9,90/mês) ou Pix avulso.

### Semana 3 — Imprensa local de BH (custo zero, alto alcance)
- Enviar um resumo mensal dos preços da **Cesta Básica da Semana em BH** (comparando a variação % entre Atacadão, Apoio Entrega e Super Nosso) para redações locais (**O Tempo**, **Estado de Minas**, **Rádio Itatiaia**, **BHAZ**). Veículos locais adoram pauta prática de economia doméstica com print real dos dados.

### Semana 4 — Conversão e Régua Automática CRM
- Acompanhar no **`cestavoa.com.br/admin`**:
  - Taxa de cadastro (visitas → e-mails verificados): meta **15%–25%**.
  - Cliques em carrinho (`/r/:code`) e avaliações.
  - Cliques de intenção em **Pro R\$ 9,90/mês** vs **Pix R\$ 2,90** → **acima de 3%–5% dos usuários ativos**, ativar o checkout automático do **Mercado Pago**.

---

## 3. Pagamento Profissional com Mercado Pago (Próxima Etapa)

**Sim, é 100% profissional usar o Mercado Pago da sua empresa (`CNPJ`)** — inclusive é uma das opções com melhor conversão no Brasil porque:
- **Pix direto (R\$ 2,90 por compra):** taxa bem menor (~0,99%), cai na hora, gera QR Code e "Pix Copia e Cola" dentro do próprio modal do Cestavoa, e o webhook libera a compra grande em segundos sem o cliente sair do site.
- **Assinatura Pro (R\$ 9,90/mês ou R\$ 79/ano):** via **Mercado Pago Preapproval / Checkout Pro**, com renovação automática no cartão ou Pix e cancelamento automático via webhook se não renovar.

Para ativarmos na próxima etapa, basta você gerar em **Mercado Pago Developers → Suas integrações → Credenciais de produção** o **`Access Token` (`APP_USR-...`)** da conta da sua empresa.
