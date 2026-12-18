import { VtexAdapter, type StoreAdapter } from '@cestavoa/adapters';
import { pickBest } from '@cestavoa/matching';
import type { ProductCandidate, RequestedSize, StoreConfig } from '@cestavoa/shared';
import type { CacheStore } from '../lib/cache.js';
import type { CatalogProductRecord, Repository } from '../lib/repository.js';

export type ShowcaseCategory =
  | 'Hortifrúti'
  | 'Açougue & Peixes'
  | 'Laticínios & Frios'
  | 'Mercearia & Grãos'
  | 'Café & Matinais'
  | 'Padaria & Lanches'
  | 'Bebidas'
  | 'Limpeza'
  | 'Higiene & Casa';

export interface ShowcaseItemSeed {
  id: string;
  name: string;
  unit: string;
  category: ShowcaseCategory;
  listLine: string;
  searchQuery: string;
}

export interface ShowcaseProduct {
  id: string;
  name: string;
  unit: string;
  category: ShowcaseCategory;
  listLine: string;
  imageUrl: string | null;
  minPriceCents: number | null;
  maxPriceCents: number | null;
  storeName: string | null;
  sampleBrand: string | null;
  sampleName: string | null;
  unitPriceLabel?: string | null;
  discountPercent?: number;
  availableStores: string[];
}

export interface ShowcaseResponse {
  cep: string;
  updatedAt: string;
  totalCatalogCount: number;
  items: ShowcaseProduct[];
}

export const SHOWCASE_SEEDS: ShowcaseItemSeed[] = [
  // ================= HORTIFRÚTI (26 itens) =================
  { id: 'banana-caturra', name: 'Banana Caturra (Nanica)', unit: '1kg', category: 'Hortifrúti', listLine: '1kg banana caturra', searchQuery: 'banana caturra nanica' },
  { id: 'banana-prata', name: 'Banana Prata', unit: '1kg', category: 'Hortifrúti', listLine: '1kg banana prata', searchQuery: 'banana prata' },
  { id: 'maca-gala', name: 'Maçã Gala / Fuji', unit: '1kg', category: 'Hortifrúti', listLine: '1kg maçã', searchQuery: 'maçã gala' },
  { id: 'laranja-pera', name: 'Laranja Pera', unit: '1kg', category: 'Hortifrúti', listLine: '1kg laranja pera', searchQuery: 'laranja pera' },
  { id: 'limao-taiti', name: 'Limão Taiti', unit: '1kg', category: 'Hortifrúti', listLine: '1kg limao taiti', searchQuery: 'limao taiti' },
  { id: 'mamao-formosa', name: 'Mamão Formosa / Papaia', unit: 'Unidade / Kg', category: 'Hortifrúti', listLine: '1 mamao', searchQuery: 'mamao papaia formosa' },
  { id: 'melancia', name: 'Melancia Inteira / Pedaço', unit: 'Unidade / Pedaço', category: 'Hortifrúti', listLine: '1 pedaco melancia', searchQuery: 'melancia' },
  { id: 'melao-amarelo', name: 'Melão Amarelo', unit: 'Unidade', category: 'Hortifrúti', listLine: '1 melao amarelo', searchQuery: 'melao amarelo' },
  { id: 'abacaxi', name: 'Abacaxi Pérola', unit: 'Unidade', category: 'Hortifrúti', listLine: '1 abacaxi perola', searchQuery: 'abacaxi perola' },
  { id: 'abacate', name: 'Abacate', unit: 'Unidade / Kg', category: 'Hortifrúti', listLine: '1 abacate', searchQuery: 'abacate' },
  { id: 'manga-palmer', name: 'Manga Palmer / Tommy', unit: '1kg', category: 'Hortifrúti', listLine: '1kg manga', searchQuery: 'manga palmer tommy' },
  { id: 'uva-sem-semente', name: 'Uva Vitória / Thompson', unit: 'Cumbuca 500g', category: 'Hortifrúti', listLine: '1 cacho uva', searchQuery: 'uva sem semente cumbuca' },
  { id: 'morango', name: 'Morango Fresco', unit: 'Bandeja 250g', category: 'Hortifrúti', listLine: '1 bandeja morango', searchQuery: 'morango bandeja' },
  { id: 'tomate-italiano', name: 'Tomate Italiano', unit: '1kg', category: 'Hortifrúti', listLine: '1kg tomate', searchQuery: 'tomate italiano' },
  { id: 'cebola-branca', name: 'Cebola Nacional', unit: '1kg', category: 'Hortifrúti', listLine: '1kg cebola', searchQuery: 'cebola branca' },
  { id: 'alho-roxo', name: 'Alho Roxo', unit: 'Pacote / Cabeça', category: 'Hortifrúti', listLine: '1 cabeca alho', searchQuery: 'alho roxo' },
  { id: 'batata-inglesa', name: 'Batata Lavada', unit: '1kg', category: 'Hortifrúti', listLine: '1kg batata inglesa', searchQuery: 'batata lavada' },
  { id: 'batata-doce', name: 'Batata Doce Rosada', unit: '1kg', category: 'Hortifrúti', listLine: '1kg batata doce', searchQuery: 'batata doce rosada' },
  { id: 'cenoura', name: 'Cenoura Extra', unit: '1kg', category: 'Hortifrúti', listLine: '1kg cenoura', searchQuery: 'cenoura' },
  { id: 'abobrinha', name: 'Abobrinha Italiana', unit: '1kg', category: 'Hortifrúti', listLine: '1kg abobrinha italiana', searchQuery: 'abobrinha italiana' },
  { id: 'chuchu', name: 'Chuchu', unit: '1kg', category: 'Hortifrúti', listLine: '1kg chuchu', searchQuery: 'chuchu' },
  { id: 'pimentao-verde', name: 'Pimentão Verde', unit: 'Unidade / Kg', category: 'Hortifrúti', listLine: '1 pimentao verde', searchQuery: 'pimentao verde' },
  { id: 'alface', name: 'Alface Americana / Crespa', unit: 'Unidade', category: 'Hortifrúti', listLine: '1 alface americana', searchQuery: 'alface americana' },
  { id: 'couve-manteiga', name: 'Couve Manteiga', unit: 'Maço', category: 'Hortifrúti', listLine: '1 maco couve manteiga', searchQuery: 'couve manteiga' },
  { id: 'brocolis', name: 'Brócolis Ninja', unit: 'Unidade', category: 'Hortifrúti', listLine: '1 brocolis ninja', searchQuery: 'brocolis ninja' },
  { id: 'gengibre', name: 'Gengibre Fresco', unit: '200g', category: 'Hortifrúti', listLine: '1 gengibre', searchQuery: 'gengibre' },

  // ================= AÇOUGUE & PEIXES (16 itens) =================
  { id: 'patinho-moido', name: 'Carne Moída Patinho', unit: 'Pacote 500g', category: 'Açougue & Peixes', listLine: '500g carne moida patinho', searchQuery: 'carne moida patinho 500g' },
  { id: 'acem-bovino', name: 'Acém Bovino em Cubos/Moído', unit: '500g', category: 'Açougue & Peixes', listLine: '500g acem bovino', searchQuery: 'acem bovino' },
  { id: 'alcatra', name: 'Bife de Alcatra Bovina', unit: '500g', category: 'Açougue & Peixes', listLine: '500g bife de alcatra', searchQuery: 'alcatra bovina' },
  { id: 'contrafile', name: 'Contrafilé Bovino', unit: '1kg', category: 'Açougue & Peixes', listLine: '1kg contrafile bovino', searchQuery: 'contra file bovino' },
  { id: 'coxao-mole', name: 'Coxão Mole Bovino', unit: '500g', category: 'Açougue & Peixes', listLine: '500g coxao mole', searchQuery: 'coxao mole' },
  { id: 'costela-bovina', name: 'Costela Bovina', unit: '1kg', category: 'Açougue & Peixes', listLine: '1kg costela bovina', searchQuery: 'costela bovina' },
  { id: 'peito-frango', name: 'Filé de Peito de Frango', unit: 'Pacote 1kg', category: 'Açougue & Peixes', listLine: '1kg peito de frango sem osso', searchQuery: 'file de peito de frango 1kg' },
  { id: 'coxa-sobrecoxa', name: 'Coxa e Sobrecoxa de Frango', unit: 'Pacote 1kg', category: 'Açougue & Peixes', listLine: '1kg coxa e sobrecoxa de frango', searchQuery: 'coxa sobrecoxa frango 1kg' },
  { id: 'file-sassami', name: 'Filézinho Sassami de Frango', unit: 'Pacote 1kg', category: 'Açougue & Peixes', listLine: '1kg filezinho sassami frango', searchQuery: 'filezinho sassami frango 1kg' },
  { id: 'lombo-suino', name: 'Lombo / Bisteca Suína', unit: '500g', category: 'Açougue & Peixes', listLine: '500g lombo suino', searchQuery: 'lombo suino' },
  { id: 'pernil-suino', name: 'Pernil Suíno', unit: '1kg', category: 'Açougue & Peixes', listLine: '1kg pernil suino', searchQuery: 'pernil suino' },
  { id: 'linguica-toscana', name: 'Linguiça Toscana Churrasco', unit: 'Pacote 700g+', category: 'Açougue & Peixes', listLine: '1 linguica toscana', searchQuery: 'linguica toscana' },
  { id: 'linguica-calabresa', name: 'Linguiça Calabresa Defumada', unit: 'Pacote ~400g', category: 'Açougue & Peixes', listLine: '1 linguica calabresa', searchQuery: 'linguica calabresa' },
  { id: 'bacon-defumado', name: 'Bacon Defumado', unit: 'Pacote ~250g', category: 'Açougue & Peixes', listLine: '200g bacon cubos', searchQuery: 'bacon defumado' },
  { id: 'file-tilapia', name: 'Filé de Tilápia Congelado', unit: 'Pacote 400g–800g', category: 'Açougue & Peixes', listLine: '500g file de tilapia', searchQuery: 'file de tilapia congelado' },
  { id: 'sardinha-atum', name: 'Atum Sólido / Ralado em Lata', unit: 'Lata 170g', category: 'Açougue & Peixes', listLine: '1 lata atum', searchQuery: 'atum solido lata 170g' },

  // ================= LATICÍNIOS & FRIOS (18 itens) =================
  { id: 'leite-integral', name: 'Leite Integral UHT', unit: 'Caixa 1L', category: 'Laticínios & Frios', listLine: '1 caixa de leite integral', searchQuery: 'leite longa vida integral 1l' },
  { id: 'leite-desnatado', name: 'Leite Desnatado UHT', unit: 'Caixa 1L', category: 'Laticínios & Frios', listLine: '1 litro leite desnatado', searchQuery: 'leite longa vida desnatado 1l' },
  { id: 'leite-semidesnatado', name: 'Leite Semidesnatado / Zero Lactose', unit: 'Caixa 1L', category: 'Laticínios & Frios', listLine: '1 caixa leite semidesnatado', searchQuery: 'leite semidesnatado 1l' },
  { id: 'ovos-brancos', name: 'Ovos Brancos Grande c/ 12', unit: 'Cartela c/ 12 un.', category: 'Laticínios & Frios', listLine: '12 ovos', searchQuery: 'ovos brancos cartela 12' },
  { id: 'ovos-pente-30', name: 'Ovos Brancos Pente c/ 30', unit: 'Pente c/ 30 un.', category: 'Laticínios & Frios', listLine: '30 ovos', searchQuery: 'ovos brancos cartela 30' },
  { id: 'queijo-minas', name: 'Queijo Minas Frescal', unit: 'Peça ~300g', category: 'Laticínios & Frios', listLine: '300g queijo minas frescal', searchQuery: 'queijo minas frescal' },
  { id: 'queijo-canastra', name: 'Queijo Minas Padrão / Meia Cura', unit: 'Peça ~400g', category: 'Laticínios & Frios', listLine: '1 queijo minas padrao', searchQuery: 'queijo minas padrao' },
  { id: 'mussarela', name: 'Queijo Muçarela Fatiado', unit: 'Bandeja 200g', category: 'Laticínios & Frios', listLine: '200g queijo mussarela fatiado', searchQuery: 'queijo mussarela fatiado' },
  { id: 'parmesao-ralado', name: 'Queijo Parmesão Ralado', unit: 'Pacote 50g', category: 'Laticínios & Frios', listLine: '1 queijo parmesao ralado', searchQuery: 'queijo parmesao ralado 50g' },
  { id: 'requeijao', name: 'Requeijão Cremoso Tradicional', unit: 'Pote 200g', category: 'Laticínios & Frios', listLine: '1 pote requeijao tradicional', searchQuery: 'requeijao cremoso tradicional 200g' },
  { id: 'creme-ricota', name: 'Creme de Ricota Light', unit: 'Pote 200g', category: 'Laticínios & Frios', listLine: '1 pote creme de ricota light', searchQuery: 'creme de ricota light' },
  { id: 'iogurte-natural', name: 'Iogurte Natural Desnatado', unit: 'Pote 170g', category: 'Laticínios & Frios', listLine: '1 iogurte natural sem acucar', searchQuery: 'iogurte natural desnatado' },
  { id: 'iogurte-grego', name: 'Iogurte Grego / Proteico', unit: 'Pote', category: 'Laticínios & Frios', listLine: '1 iogurte grego', searchQuery: 'iogurte grego tradicional' },
  { id: 'manteiga', name: 'Manteiga com Sal', unit: 'Pote 200g', category: 'Laticínios & Frios', listLine: '1 manteiga com sal 200g', searchQuery: 'manteiga com sal 200g' },
  { id: 'margarina', name: 'Margarina Cremosa com Sal', unit: 'Pote 500g', category: 'Laticínios & Frios', listLine: '1 margarina 500g', searchQuery: 'margarina com sal 500g' },
  { id: 'creme-de-leite', name: 'Creme de Leite UHT', unit: 'Caixinha 200g', category: 'Laticínios & Frios', listLine: '1 creme de leite 200g', searchQuery: 'creme de leite 200g' },
  { id: 'presunto-cozido', name: 'Presunto Cozido Fatiado', unit: 'Bandeja 200g', category: 'Laticínios & Frios', listLine: '200g presunto cozido fatiado', searchQuery: 'presunto cozido fatiado' },
  { id: 'peito-peru', name: 'Peito de Peru Defumado', unit: 'Bandeja 200g', category: 'Laticínios & Frios', listLine: '200g peito de peru fatiado', searchQuery: 'peito de peru fatiado' },

  // ================= MERCEARIA & GRÃOS (22 itens) =================
  { id: 'arroz-5kg', name: 'Arroz Branco Tipo 1', unit: 'Pacote 5kg', category: 'Mercearia & Grãos', listLine: '1 arroz branco 5kg', searchQuery: 'arroz branco tipo 1 5kg' },
  { id: 'arroz-integral', name: 'Arroz Integral Tipo 1', unit: 'Pacote 1kg', category: 'Mercearia & Grãos', listLine: '1 arroz integral 1kg', searchQuery: 'arroz integral 1kg' },
  { id: 'feijao-carioca', name: 'Feijão Carioca Tipo 1', unit: 'Pacote 1kg', category: 'Mercearia & Grãos', listLine: '1 feijao carioca 1kg', searchQuery: 'feijao carioca tipo 1 1kg' },
  { id: 'feijao-preto', name: 'Feijão Preto Tipo 1', unit: 'Pacote 1kg', category: 'Mercearia & Grãos', listLine: '1 feijao preto 1kg', searchQuery: 'feijao preto tipo 1 1kg' },
  { id: 'azeite-500ml', name: 'Azeite Extra Virgem', unit: 'Vidro 500ml', category: 'Mercearia & Grãos', listLine: '1 azeite extra virgem 500ml', searchQuery: 'azeite extra virgem 500ml' },
  { id: 'oleo-soja', name: 'Óleo de Soja', unit: 'Garrafa 900ml', category: 'Mercearia & Grãos', listLine: '1 oleo de soja 900ml', searchQuery: 'oleo de soja 900ml' },
  { id: 'macarrao-espaguete', name: 'Macarrão Espaguete', unit: 'Pacote 500g', category: 'Mercearia & Grãos', listLine: '1 macarrao espaguete 500g', searchQuery: 'macarrao espaguete 500g' },
  { id: 'macarrao-parafuso', name: 'Macarrão Parafuso / Penne', unit: 'Pacote 500g', category: 'Mercearia & Grãos', listLine: '1 macarrao parafuso 500g', searchQuery: 'macarrao parafuso 500g' },
  { id: 'molho-tomate', name: 'Molho de Tomate Tradicional', unit: 'Sachê 300g', category: 'Mercearia & Grãos', listLine: '1 molho de tomate', searchQuery: 'molho de tomate tradicional' },
  { id: 'extrato-tomate', name: 'Extrato de Tomate Concentrado', unit: 'Pote / Lata', category: 'Mercearia & Grãos', listLine: '1 extrato de tomate', searchQuery: 'extrato de tomate elefante' },
  { id: 'farinha-trigo', name: 'Farinha de Trigo Tradicional', unit: 'Pacote 1kg', category: 'Mercearia & Grãos', listLine: '1kg farinha de trigo', searchQuery: 'farinha de trigo 1kg' },
  { id: 'farinha-mandioca', name: 'Farinha de Mandioca Torrada', unit: 'Pacote 500g–1kg', category: 'Mercearia & Grãos', listLine: '1 farinha de mandioca', searchQuery: 'farinha de mandioca' },
  { id: 'fuba-mimoso', name: 'Fubá Mimoso', unit: 'Pacote 500g–1kg', category: 'Mercearia & Grãos', listLine: '1 fuba mimoso', searchQuery: 'fuba mimoso' },
  { id: 'milho-verde', name: 'Milho Verde em Conserva', unit: 'Lata 170g', category: 'Mercearia & Grãos', listLine: '1 lata milho verde', searchQuery: 'milho verde lata' },
  { id: 'ervilha-conserva', name: 'Ervilha em Conserva', unit: 'Lata 170g', category: 'Mercearia & Grãos', listLine: '1 lata ervilha', searchQuery: 'ervilha lata' },
  { id: 'batata-palha', name: 'Batata Palha Tradicional', unit: 'Pacote', category: 'Mercearia & Grãos', listLine: '1 pacote batata palha', searchQuery: 'batata palha tradicional' },
  { id: 'sal-refinado', name: 'Sal Refinado Iodado', unit: 'Pacote 1kg', category: 'Mercearia & Grãos', listLine: '1kg sal refinado', searchQuery: 'sal refinado cisne 1kg' },
  { id: 'maionese', name: 'Maionese Tradicional', unit: 'Pote 500g', category: 'Mercearia & Grãos', listLine: '1 maionese 500g', searchQuery: 'maionese hellmanns 500g' },
  { id: 'ketchup', name: 'Ketchup Tradicional', unit: 'Frasco', category: 'Mercearia & Grãos', listLine: '1 ketchup tradicional', searchQuery: 'ketchup heinz tradicional' },
  { id: 'shoyu', name: 'Molho Shoyu Tradicional', unit: 'Frasco 150ml+', category: 'Mercearia & Grãos', listLine: '1 molho shoyu', searchQuery: 'molho shoyu tradicional' },
  { id: 'leite-condensado', name: 'Leite Condensado Integral', unit: 'Caixinha 395g', category: 'Mercearia & Grãos', listLine: '1 leite condensado 395g', searchQuery: 'leite condensado 395g' },
  { id: 'gelatina-po', name: 'Gelatina em Pó Sabores', unit: 'Caixinha 20g', category: 'Mercearia & Grãos', listLine: '1 gelatina em po sabores', searchQuery: 'gelatina em po sabores' },

  // ================= CAFÉ & MATINAIS (14 itens) =================
  { id: 'cafe-500g', name: 'Café Torrado e Moído 500g', unit: 'Pacote 500g', category: 'Café & Matinais', listLine: '1 cafe 500g', searchQuery: 'cafe 3 coracoes tradicional 500g' },
  { id: 'cafe-soluvel', name: 'Café Solúvel Tradicional', unit: 'Sachê / Vidro', category: 'Café & Matinais', listLine: '1 cafe soluvel', searchQuery: 'cafe soluvel tradicional' },
  { id: 'acucar-cristal', name: 'Açúcar Cristal', unit: 'Pacote 5kg', category: 'Café & Matinais', listLine: '1 acucar cristal 5kg', searchQuery: 'acucar cristal 5kg' },
  { id: 'acucar-refinado', name: 'Açúcar Refinado', unit: 'Pacote 1kg', category: 'Café & Matinais', listLine: '1kg acucar refinado', searchQuery: 'acucar refinado uniao 1kg' },
  { id: 'achocolatado', name: 'Achocolatado em Pó', unit: 'Lata / Sachê 370g+', category: 'Café & Matinais', listLine: '1 achocolatado em po', searchQuery: 'nescau achocolatado' },
  { id: 'cacau-100', name: 'Cacau em Pó 100%', unit: 'Pacote 200g', category: 'Café & Matinais', listLine: '1 pacote cacau em po 100%', searchQuery: 'cacau em po 100%' },
  { id: 'leite-em-po', name: 'Leite em Pó Integral', unit: 'Lata / Pacote 400g', category: 'Café & Matinais', listLine: '1 pacote leite em po 400g', searchQuery: 'leite em po integral 400g' },
  { id: 'aveia-flocos', name: 'Aveia em Flocos', unit: 'Caixa / Pacote', category: 'Café & Matinais', listLine: '1 aveia em flocos', searchQuery: 'aveia em flocos quaker' },
  { id: 'granola', name: 'Granola Tradicional', unit: 'Pacote', category: 'Café & Matinais', listLine: '1 granola tradicional', searchQuery: 'granola tradicional' },
  { id: 'tapioca', name: 'Goma de Tapioca Hidratada', unit: 'Pacote 500g', category: 'Café & Matinais', listLine: '500g goma de tapioca', searchQuery: 'goma de tapioca 500g' },
  { id: 'flocao-milho', name: 'Flocão de Milho (Cuscuz)', unit: 'Pacote 500g', category: 'Café & Matinais', listLine: '1 pacote flocao de milho', searchQuery: 'flocao de milho 500g' },
  { id: 'semente-chia', name: 'Semente de Chia', unit: 'Pacote', category: 'Café & Matinais', listLine: '1 pacote semente de chia', searchQuery: 'semente de chia' },
  { id: 'castanha-para', name: 'Castanha do Pará', unit: 'Pacote 100g+', category: 'Café & Matinais', listLine: '100g castanha do para', searchQuery: 'castanha do para' },
  { id: 'goiabada', name: 'Goiabada Cascão', unit: 'Pacote 300g', category: 'Café & Matinais', listLine: '1 goiabada cascao 300g', searchQuery: 'goiabada cascao 300g' },

  // ================= PADARIA & LANCHES (14 itens) =================
  { id: 'pao-forma-tradicional', name: 'Pão de Forma Tradicional', unit: 'Pacote ~400g', category: 'Padaria & Lanches', listLine: '1 pacote pao de forma tradicional', searchQuery: 'pao de forma tradicional pullman' },
  { id: 'pao-integral', name: 'Pão de Forma Integral', unit: 'Pacote ~400g', category: 'Padaria & Lanches', listLine: '1 pacote pao de forma integral', searchQuery: 'pao de forma integral' },
  { id: 'rap10', name: 'Wrap Integral Rap10', unit: 'Pacote', category: 'Padaria & Lanches', listLine: '1 pacote wrap integral rap10', searchQuery: 'rap10 integral' },
  { id: 'pao-hamburguer', name: 'Pão de Hambúrguer', unit: 'Pacote', category: 'Padaria & Lanches', listLine: '1 pacote pao de hamburguer', searchQuery: 'pao de hamburguer' },
  { id: 'pao-hotdog', name: 'Pão de Hot Dog', unit: 'Pacote', category: 'Padaria & Lanches', listLine: '1 pacote pao de hot dog', searchQuery: 'pao hot dog' },
  { id: 'pao-queijo-cong', name: 'Pão de Queijo Congelado', unit: 'Pacote', category: 'Padaria & Lanches', listLine: '1 pacote pao de queijo congelado', searchQuery: 'pao de queijo tradicional congelado' },
  { id: 'biscoito-maisena', name: 'Biscoito Maisena', unit: 'Pacote', category: 'Padaria & Lanches', listLine: '1 pacote biscoito maisena', searchQuery: 'biscoito maisena' },
  { id: 'biscoito-cream-cracker', name: 'Biscoito Água e Sal / Cream Cracker', unit: 'Pacote', category: 'Padaria & Lanches', listLine: '1 pacote biscoito cream cracker', searchQuery: 'biscoito cream cracker' },
  { id: 'biscoito-polvilho', name: 'Biscoito de Polvilho Mineiro', unit: 'Pacote', category: 'Padaria & Lanches', listLine: '1 pacote biscoito de polvilho', searchQuery: 'biscoito polvilho' },
  { id: 'torrada', name: 'Torrada Tradicional / Integral', unit: 'Pacote 142g+', category: 'Padaria & Lanches', listLine: '1 pacote torrada tradicional', searchQuery: 'torrada bauducco' },
  { id: 'chocolate-barra', name: 'Chocolate em Barra', unit: 'Barra 80g–90g', category: 'Padaria & Lanches', listLine: '1 chocolate barra', searchQuery: 'chocolate barra ao leite lacta' },
  { id: 'coco-ralado', name: 'Coco Ralado', unit: 'Pacote 100g', category: 'Padaria & Lanches', listLine: '1 pacote coco ralado 100g', searchQuery: 'coco ralado 100g' },
  { id: 'doce-de-leite', name: 'Doce de Leite Mineiro', unit: 'Pote 400g', category: 'Padaria & Lanches', listLine: '1 doce de leite 400g', searchQuery: 'doce de leite 400g' },
  { id: 'salsicha-hotdog', name: 'Salsicha Hot Dog', unit: 'Pacote 500g', category: 'Padaria & Lanches', listLine: '500g salsicha hot dog', searchQuery: 'salsicha hot dog' },

  // ================= BEBIDAS (14 itens) =================
  { id: 'agua-mineral-15l', name: 'Água Mineral Sem Gás 1,5L', unit: 'Garrafa 1,5L', category: 'Bebidas', listLine: '1 agua mineral sem gas 1,5l', searchQuery: 'agua mineral sem gas 1,5l' },
  { id: 'agua-com-gas', name: 'Água Mineral Com Gás 500ml', unit: 'Garrafa 500ml', category: 'Bebidas', listLine: '1 agua mineral com gas 500ml', searchQuery: 'agua mineral com gas 500ml' },
  { id: 'agua-coco', name: 'Água de Coco 1L', unit: 'Caixa 1L', category: 'Bebidas', listLine: '1 agua de coco 1l', searchQuery: 'agua de coco 1l' },
  { id: 'suco-uva-integral', name: 'Suco de Uva Integral 1L–1,5L', unit: 'Garrafa', category: 'Bebidas', listLine: '1 suco de uva integral', searchQuery: 'suco de uva integral' },
  { id: 'suco-laranja', name: 'Suco de Laranja Integral', unit: 'Garrafa 900ml–1L', category: 'Bebidas', listLine: '1 suco de laranja integral', searchQuery: 'suco laranja integral 900ml' },
  { id: 'coca-cola-2l', name: 'Refrigerante Cola 2L', unit: 'Garrafa 2L', category: 'Bebidas', listLine: '1 coca cola 2l', searchQuery: 'coca cola 2l' },
  { id: 'guarana-2l', name: 'Refrigerante Guaraná 2L', unit: 'Garrafa 2L', category: 'Bebidas', listLine: '1 guarana antarctica 2l', searchQuery: 'guarana antarctica 2l' },
  { id: 'cerveja-pilsen', name: 'Cerveja Pilsen / Puro Malte Lata', unit: 'Lata 350ml', category: 'Bebidas', listLine: '6 cerveja lata 350ml', searchQuery: 'cerveja puro malte lata 350ml' },
  { id: 'cerveja-heineken', name: 'Cerveja Long Neck 330ml', unit: 'Garrafa 330ml', category: 'Bebidas', listLine: '6 cerveja long neck', searchQuery: 'cerveja heineken long neck 330ml' },
  { id: 'vinho-tinto', name: 'Vinho Tinto Seco 750ml', unit: 'Garrafa 750ml', category: 'Bebidas', listLine: '1 vinho tinto 750ml', searchQuery: 'vinho tinto seco 750ml' },
  { id: 'energetico', name: 'Energético Lata 250ml–473ml', unit: 'Lata', category: 'Bebidas', listLine: '1 energetico lata', searchQuery: 'energetico monster red bull' },
  { id: 'cha-mate', name: 'Chá Mate Gelado 1,5L', unit: 'Garrafa 1,5L', category: 'Bebidas', listLine: '1 cha mate 1,5l', searchQuery: 'cha mate leao 1,5l' },
  { id: 'whey-bebida', name: 'Bebida Láctea Proteica (15g–24g)', unit: 'Caixinha 250ml', category: 'Bebidas', listLine: '1 bebida proteica yo pro', searchQuery: 'bebida lactea proteica yopro' },
  { id: 'leite-vegetal', name: 'Bebida Vegetal Aveia / Amêndoa 1L', unit: 'Caixa 1L', category: 'Bebidas', listLine: '1 leite vegetal 1l', searchQuery: 'bebida vegetal aveia 1l' },

  // ================= LIMPEZA (14 itens) =================
  { id: 'detergente', name: 'Detergente Líquido Neutro', unit: 'Frasco 500ml', category: 'Limpeza', listLine: '1 detergente liquido neutro 500ml', searchQuery: 'detergente liquido ype 500ml' },
  { id: 'sabao-liquido', name: 'Sabão Líquido Lava-Roupas 3L', unit: 'Galão 3L', category: 'Limpeza', listLine: '1 sabao liquido lava roupas 3l', searchQuery: 'sabao liquido omo 3l' },
  { id: 'sabao-em-po', name: 'Sabão em Pó 1,6kg–2,2kg', unit: 'Caixa / Sachê', category: 'Limpeza', listLine: '1 sabao em po 1,6kg', searchQuery: 'sabao em po omo' },
  { id: 'amaciante', name: 'Amaciante Concentrado / 2L', unit: 'Frasco', category: 'Limpeza', listLine: '1 amaciante de roupas', searchQuery: 'amaciante downy comfort' },
  { id: 'agua-sanitaria', name: 'Água Sanitária 2L', unit: 'Frasco 2L', category: 'Limpeza', listLine: '1 agua sanitaria 2l', searchQuery: 'agua sanitaria qboa 2l' },
  { id: 'desinfetante', name: 'Desinfetante Perfumado 2L', unit: 'Frasco 2L', category: 'Limpeza', listLine: '1 desinfetante 2l', searchQuery: 'desinfetante pinho sol 2l' },
  { id: 'multiuso', name: 'Limpador Multiuso 500ml', unit: 'Frasco 500ml', category: 'Limpeza', listLine: '1 limpador multiuso 500ml', searchQuery: 'limpador multiuso veja 500ml' },
  { id: 'alcool-limpeza', name: 'Álcool Líquido / Gel 70% / 46%', unit: 'Frasco 500ml–1L', category: 'Limpeza', listLine: '1 alcool limpeza 1l', searchQuery: 'alcool limpeza 1l' },
  { id: 'esponja-louca', name: 'Esponja de Louça Dupla Face', unit: 'Pacote c/ 3–4 un.', category: 'Limpeza', listLine: '1 pacote esponja de louca', searchQuery: 'esponja dupla face scotch brite' },
  { id: 'la-de-aco', name: 'Lã de Aço Bombril', unit: 'Pacote c/ 8 un.', category: 'Limpeza', listLine: '1 bombril la de aco', searchQuery: 'la de aco bombril' },
  { id: 'saco-lixo-50l', name: 'Saco de Lixo 50L', unit: 'Rolo', category: 'Limpeza', listLine: '1 rolo saco de lixo 50l', searchQuery: 'saco para lixo 50l' },
  { id: 'saco-lixo-100l', name: 'Saco de Lixo 100L Reforçado', unit: 'Rolo', category: 'Limpeza', listLine: '1 rolo saco de lixo 100l', searchQuery: 'saco para lixo 100l' },
  { id: 'inseticida', name: 'Inseticida Aerosol', unit: 'Tubo 360ml+', category: 'Limpeza', listLine: '1 inseticida aerosol', searchQuery: 'inseticida sbp raid' },
  { id: 'tira-manchas', name: 'Tira-Manchas em Pó / Líquido', unit: 'Pote / Frasco', category: 'Limpeza', listLine: '1 tira manchas vanish', searchQuery: 'tira manchas vanish' },

  // ================= HIGIENE & CASA (12 itens) =================
  { id: 'papel-higienico', name: 'Papel Higiênico Folha Dupla c/ 12', unit: 'Pacote c/ 12 rolos', category: 'Higiene & Casa', listLine: '1 papel higienico folha dupla 12 rolos', searchQuery: 'papel higienico folha dupla 12' },
  { id: 'papel-toalha', name: 'Papel Toalha Multiuso', unit: 'Pacote c/ 2 rolos', category: 'Higiene & Casa', listLine: '1 papel toalha 2 rolos', searchQuery: 'papel toalha 2 rolos' },
  { id: 'guardanapo', name: 'Guardanapo de Papel', unit: 'Pacote c/ 50 un.', category: 'Higiene & Casa', listLine: '1 guardanapo de papel', searchQuery: 'guardanapo papel' },
  { id: 'sabonete', name: 'Sabonete em Barra', unit: 'Unidade / Pack', category: 'Higiene & Casa', listLine: '4 sabonete em barra', searchQuery: 'sabonete em barra dove lux' },
  { id: 'creme-dental', name: 'Creme Dental 90g', unit: 'Tubo 90g', category: 'Higiene & Casa', listLine: '2 creme dental 90g', searchQuery: 'creme dental colgate 90g' },
  { id: 'escova-dental', name: 'Escova Dental Macia', unit: 'Unidade / Pack', category: 'Higiene & Casa', listLine: '1 escova dental', searchQuery: 'escova dental colgate oral b' },
  { id: 'fio-dental', name: 'Fio Dental 50m–100m', unit: 'Unidade', category: 'Higiene & Casa', listLine: '1 fio dental', searchQuery: 'fio dental johnsons oral b' },
  { id: 'shampoo', name: 'Shampoo Uso Diário 325ml–400ml', unit: 'Frasco', category: 'Higiene & Casa', listLine: '1 shampoo 400ml', searchQuery: 'shampoo pantene elseve 400ml' },
  { id: 'condicionador', name: 'Condicionador 325ml–400ml', unit: 'Frasco', category: 'Higiene & Casa', listLine: '1 condicionador 400ml', searchQuery: 'condicionador pantene elseve' },
  { id: 'desodorante', name: 'Desodorante Aerosol Antitranspirante', unit: 'Frasco 150ml', category: 'Higiene & Casa', listLine: '1 desodorante aerosol', searchQuery: 'desodorante aerosol rexona dove' },
  { id: 'papel-aluminio', name: 'Papel Alumínio Rolo 7,5m', unit: 'Rolo', category: 'Higiene & Casa', listLine: '1 papel aluminio', searchQuery: 'papel aluminio rolo' },
  { id: 'filme-pvc', name: 'Filme PVC Esticável', unit: 'Rolo 15m–30m', category: 'Higiene & Casa', listLine: '1 filme pvc', searchQuery: 'filme pvc rolo' },
];

async function runPool<T>(tasks: Array<() => Promise<T>>, concurrency: number): Promise<T[]> {
  const results = new Array<T>(tasks.length);
  let cursor = 0;

  async function worker() {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= tasks.length) break;
      results[idx] = await tasks[idx]();
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker())
  );
  return results;
}

function parseSeedRequestedSize(unit: string): RequestedSize | undefined {
  const m = unit.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)\b/i);
  if (!m) return undefined;
  const val = parseFloat(m[1].replace(',', '.'));
  const u = m[2].toLowerCase();
  if (!(val > 0)) return undefined;
  if (u === 'kg') return { value: Math.round(val * 1000), unit: 'g', label: `${val}kg` };
  if (u === 'g') return { value: Math.round(val), unit: 'g', label: `${val}g` };
  if (u === 'l') return { value: Math.round(val * 1000), unit: 'ml', label: `${val}l` };
  return { value: Math.round(val), unit: 'ml', label: `${val}ml` };
}

function resolveDisplayPriceCents(seed: ShowcaseItemSeed, c: ProductCandidate): number {
  const wantsKg = seed.unit.toLowerCase().includes('1kg');
  if (
    wantsKg &&
    c.measurementUnit === 'kg' &&
    c.unitMultiplier > 0 &&
    c.unitMultiplier < 0.7 &&
    c.unitPriceCents > 0
  ) {
    return c.unitPriceCents;
  }
  return c.effectivePriceCents;
}

function toShowcaseProduct(
  seed: ShowcaseItemSeed,
  rec?: CatalogProductRecord
): ShowcaseProduct {
  if (!rec) {
    return {
      id: seed.id,
      name: seed.name,
      unit: seed.unit,
      category: seed.category,
      listLine: seed.listLine,
      imageUrl: null,
      minPriceCents: null,
      maxPriceCents: null,
      storeName: null,
      sampleBrand: null,
      sampleName: null,
      unitPriceLabel: null,
      availableStores: [],
    };
  }
  return {
    id: seed.id,
    name: seed.name,
    unit: seed.unit,
    category: seed.category,
    listLine: seed.listLine,
    imageUrl: rec.imageUrl,
    minPriceCents: rec.minPriceCents,
    maxPriceCents: rec.maxPriceCents,
    storeName: rec.bestStoreName,
    sampleBrand: rec.sampleBrand,
    sampleName: rec.sampleName,
    unitPriceLabel: rec.unitPriceLabel,
    discountPercent: rec.discountPercent ?? undefined,
    availableStores: rec.availableStores,
  };
}

export async function syncShowcaseCatalog(params: {
  repo: Repository;
  cache?: CacheStore;
  adapterFactory?: (store: StoreConfig) => StoreAdapter;
  cep?: string;
  category?: string;
  force?: boolean;
}): Promise<{ syncedCount: number; records: CatalogProductRecord[] }> {
  const cleanCep = (params.cep ?? '30130010').replace(/\D/g, '') || '30130010';
  const existingList = await params.repo.listCatalogProducts();
  const existingMap = new Map(existingList.map((r) => [r.id, r]));

  const targetSeeds =
    params.category && params.category !== 'Todos'
      ? SHOWCASE_SEEDS.filter((s) => s.category === params.category)
      : SHOWCASE_SEEDS;

  const staleCutoffMs = Date.now() - 12 * 60 * 60 * 1000;
  const seedsToFetch = targetSeeds.filter((seed) => {
    if (params.force) return true;
    const prev = existingMap.get(seed.id);
    if (!prev) return true;
    if (!prev.imageUrl && prev.minPriceCents === null) return true;
    return new Date(prev.syncedAt).getTime() < staleCutoffMs;
  });

  if (seedsToFetch.length === 0) {
    return { syncedCount: 0, records: existingList };
  }

  const adapterFactory =
    params.adapterFactory ?? ((store: StoreConfig) => VtexAdapter.fromStoreConfig(store));
  const stores = (await params.repo.getActiveStores()).slice(0, 3);

  const storeEntries = await Promise.all(
    stores.map(async (store) => {
      const adapter = adapterFactory(store);
      let regionId: string | null = null;
      try {
        regionId = await adapter.getRegionId(cleanCep);
      } catch {
        regionId = null;
      }
      return { store, adapter, regionId };
    })
  );

  const nowIso = new Date().toISOString();
  const refreshed = await runPool(
    seedsToFetch.map((seed) => async (): Promise<CatalogProductRecord> => {
      const matches: Array<{
        storeName: string;
        candidate: ProductCandidate;
        displayPriceCents: number;
        fallbackImages: string[];
      }> = [];

      const requestedSize = parseSeedRequestedSize(seed.unit);
      await Promise.all(
        storeEntries.map(async ({ store, adapter, regionId }) => {
          try {
            const candidates = await adapter.search(seed.searchQuery, regionId, 16);
            const decision = pickBest(seed.searchQuery, candidates, undefined, requestedSize);
            // Match estrito: não aceita item aleatório se o algoritmo rejeitou tudo (evita foto errada)
            const chosen = decision.selected;
            if (chosen && chosen.effectivePriceCents > 0) {
              const fallbackImages = [chosen, ...decision.alternatives]
                .map((c) => c.imageUrl)
                .filter((u): u is string => Boolean(u && u.startsWith('http')));
              matches.push({
                storeName: store.name,
                candidate: chosen,
                displayPriceCents: resolveDisplayPriceCents(seed, chosen),
                fallbackImages,
              });
            }
          } catch {
            // ignora falha individual de loja
          }
        })
      );

      if (matches.length === 0) {
        const prev = !params.force ? existingMap.get(seed.id) : undefined;
        if (prev) return { ...prev, syncedAt: nowIso };
        return {
          id: seed.id,
          name: seed.name,
          unit: seed.unit,
          category: seed.category,
          listLine: seed.listLine,
          searchQuery: seed.searchQuery,
          imageUrl: null,
          minPriceCents: null,
          maxPriceCents: null,
          bestStoreName: null,
          sampleBrand: null,
          sampleName: null,
          unitPriceLabel: null,
          discountPercent: null,
          availableStores: [],
          syncedAt: nowIso,
        };
      }

      const sortedByPrice = [...matches].sort((a, b) => a.displayPriceCents - b.displayPriceCents);
      const best = sortedByPrice[0];
      const maxPrice = sortedByPrice[sortedByPrice.length - 1].displayPriceCents;
      const availableStores = sortedByPrice.map((m) => m.storeName);

      // Apenas 1 imagem canônica por item (prioriza a do mais barato ou a 1ª válida)
      const imageWithUrl =
        best.fallbackImages[0] ??
        sortedByPrice.flatMap((m) => m.fallbackImages)[0] ??
        null;

      return {
        id: seed.id,
        name: seed.name,
        unit: seed.unit,
        category: seed.category,
        listLine: seed.listLine,
        searchQuery: seed.searchQuery,
        imageUrl: imageWithUrl,
        minPriceCents: best.displayPriceCents,
        maxPriceCents: maxPrice,
        bestStoreName: best.storeName,
        sampleBrand: best.candidate.brand || null,
        sampleName: best.candidate.name || null,
        unitPriceLabel: best.candidate.normalizedUnitPriceLabel ?? null,
        discountPercent: best.candidate.discountPercent ?? null,
        availableStores,
        syncedAt: nowIso,
      };
    }),
    6
  );

  await params.repo.upsertCatalogProducts(refreshed);
  for (const r of refreshed) {
    existingMap.set(r.id, r);
  }

  return {
    syncedCount: refreshed.length,
    records: Array.from(existingMap.values()),
  };
}

export async function getShowcaseCatalog(params: {
  repo: Repository;
  cache: CacheStore;
  adapterFactory?: (store: StoreConfig) => StoreAdapter;
  cep?: string;
  category?: string;
}): Promise<ShowcaseResponse> {
  const cleanCep = (params.cep ?? '30130010').replace(/\D/g, '') || '30130010';
  const requestedCategory =
    params.category && params.category !== 'Todos' ? params.category : 'Hortifrúti';
  const cepPrefix = cleanCep.slice(0, 5);
  const cacheKey = `showcase:v2:${cepPrefix}:${requestedCategory}`;

  const existing = await params.repo.listCatalogProducts();
  const hasAnyForRequested = existing.some(
    (r) => r.category === requestedCategory && (r.imageUrl || r.minPriceCents !== null)
  );

  const cached = await params.cache.get<boolean>(cacheKey);
  if (!cached || !hasAnyForRequested) {
    const syncRes = await syncShowcaseCatalog({
      repo: params.repo,
      cache: params.cache,
      adapterFactory: params.adapterFactory,
      cep: cleanCep,
      category: requestedCategory,
    });
    if (syncRes.records.some((r) => r.category === requestedCategory && r.imageUrl)) {
      await params.cache.set(cacheKey, true, 6 * 60 * 60);
    }
  }

  const latestRecords = await params.repo.listCatalogProducts();
  const recordMap = new Map(latestRecords.map((r) => [r.id, r]));

  const items = SHOWCASE_SEEDS.map((seed) =>
    toShowcaseProduct(seed, recordMap.get(seed.id))
  );

  return {
    cep: cleanCep,
    updatedAt: new Date().toISOString(),
    totalCatalogCount: SHOWCASE_SEEDS.length,
    items,
  };
}
