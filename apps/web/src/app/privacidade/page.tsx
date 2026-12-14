import Link from 'next/link';

export const metadata = {
  title: 'Política de Privacidade e Termos (LGPD) — cestavoa',
  description:
    'Como o Cestavoa trata seus dados conforme a LGPD e exibe preços consultados nos supermercados de Belo Horizonte.',
};

export default function PrivacidadePage() {
  return (
    <main className="min-h-screen bg-[#FAF8F4] text-[#1C1917] px-4 py-10">
      <div className="max-w-3xl mx-auto bg-[#FFFDF9] border border-[#E7E2D8] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between gap-3 flex-wrap border-b border-[#EFEAE0] pb-4">
          <div className="flex items-center gap-3">
            <img
              src="/logo-mark.png"
              alt="Cesta Voa"
              width={44}
              height={44}
              className="w-11 h-11 object-contain shrink-0"
            />
            <div>
              <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#DCFCE7] text-[#166534]">
                LGPD &amp; Transparência
              </span>
              <h1 className="text-2xl font-extrabold mt-2 text-[#14532D]">
                Política de Privacidade e Termos de Uso — Cestavoa
              </h1>
            </div>
          </div>
          <Link
            href="/"
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#15803D] hover:bg-[#166534] text-white transition"
          >
            ← Voltar para o comparador
          </Link>
        </div>

        <section className="space-y-2 text-sm leading-relaxed text-[#44403C]">
          <h2 className="text-base font-bold text-[#1C1917]">1. Dados coletados e finalidade</h2>
          <p>
            Para comparar preços e montar seu carrinho em Belo Horizonte, o Cestavoa coleta apenas o
            necessário para operar o serviço:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong>CEP e lista de compras:</strong> usados em tempo real para consultar preços,
              estoque e disponibilidade nos supermercados participantes para a sua região.
            </li>
            <li>
              <strong>E-mail (opcional):</strong> solicitado apenas quando você ativa os 7 dias
              grátis ou manifesta interesse nos planos Pro / Pix avulso.
            </li>
            <li>
              <strong>Identificadores técnicos:</strong> código local do navegador (
              <code>cestavoa_client_id</code>) e registro técnico de requisição para aplicar com
              segurança as regras do plano gratuito (até 10 itens por lista e até 2 comparações por
              mês).
            </li>
          </ul>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-[#44403C]">
          <h2 className="text-base font-bold text-[#1C1917]">
            2. Seus direitos na LGPD (Lei nº 13.709/2018)
          </h2>
          <p>
            Você pode solicitar a confirmação de tratamento, acesso, correção ou exclusão definitiva
            dos seus dados pessoais e listas salvas a qualquer momento pelo e-mail{' '}
            <a
              href="mailto:contato@cestavoa.com.br"
              className="underline font-semibold text-[#15803D]"
            >
              contato@cestavoa.com.br
            </a>
            . Caso enviemos comunicações sobre economia ou carrinhos salvos mediante seu
            consentimento, todo e-mail incluirá link imediato de descadastro.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-[#44403C]">
          <h2 className="text-base font-bold text-[#1C1917]">
            3. Transparência sobre preços, estoque e fretes
          </h2>
          <p>
            Os preços, descontos e disponibilidade são consultados diretamente nos catálogos
            públicos dos supermercados (Atacadão, Apoio Entrega e Super Nosso) no momento da
            comparação e estão sujeitos a alteração pelas lojas a qualquer instante.
          </p>
          <p>
            Os valores de frete exibidos antes da abertura do carrinho são estimativas médias; o
            frete final, eventuais taxas regionais e o cumprimento do pedido mínimo são confirmados
            diretamente no checkout oficial do mercado escolhido. Se notar qualquer divergência, use
            o botão <em>&ldquo;Item errado?&rdquo;</em> na tabela.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-[#44403C]">
          <h2 className="text-base font-bold text-[#1C1917]">4. Planos e regras de uso</h2>
          <p>
            O plano gratuito permite comparar listas com até 10 itens e realizar até 2 comparações
            por mês. Novos usuários podem ativar 7 dias grátis com acesso total por e-mail. Após o
            período gratuito, é possível continuar no plano gratuito dentro desses limites, assinar o
            plano Pro ou liberar compras avulsas via Pix.
          </p>
        </section>
      </div>
    </main>
  );
}
