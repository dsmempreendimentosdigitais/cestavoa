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
  availableStores?: string[];
}

export interface WeeklyPreset {
  id: string;
  label: string;
  subtitle: string;
  badge: string;
  text: string;
}

export const WEEKLY_PRESETS: WeeklyPreset[] = [
  {
    id: 'sacolao',
    label: 'Sacolão da Semana',
    subtitle: 'Frutas, legumes e verduras frescas',
    badge: 'Hortifrúti',
    text: '1kg banana prata\n1kg maçã\n1kg laranja pera\n1 bandeja morango\n1kg tomate\n1kg cebola\n1kg batata inglesa\n1 alface americana\n1 maco couve manteiga\n1 cenoura',
  },
  {
    id: 'cafe_manha',
    label: 'Café da Manhã da Semana',
    subtitle: 'Leite, café 500g, pão, queijo e ovos',
    badge: 'Manhã',
    text: '4 caixas de leite integral\n1 cafe 500g\n1 pacote pao de forma integral\n300g queijo minas frescal\n12 ovos\n1 manteiga com sal 200g\n1 pote requeijao tradicional\n1kg banana prata',
  },
  {
    id: 'almoco',
    label: 'Itens para Almoço',
    subtitle: 'Base completa da semana + carnes',
    badge: 'Almoço',
    text: '1 arroz branco 5kg\n2 feijao carioca 1kg\n1kg peito de frango sem osso\n500g carne moida patinho\n1 azeite extra virgem 500ml\n1 macarrao espaguete 500g\n2 molho de tomate\n1kg tomate\n1kg cebola\n1 cabeca alho',
  },
  {
    id: 'lanches',
    label: 'Itens para Lanches',
    subtitle: 'Lanches práticos de manhã e tarde',
    badge: 'Lanches',
    text: '1 pacote wrap integral rap10\n1 pacote pao de forma integral\n1 pote creme de ricota light\n200g queijo mussarela fatiado\n200g peito de peru fatiado\n4 iogurte natural sem acucar\n1 aveia em flocos\n1kg maçã\n100g castanha do para',
  },
  {
    id: 'semana',
    label: 'Lista Rápida (6 itens)',
    subtitle: 'Essenciais para testar em 1 clique',
    badge: 'Grátis',
    text: '5 caixas de leite integral\n1 arroz branco 5kg\n1 feijao carioca 1kg\n1kg banana prata\n1 cafe 500g\n1 azeite extra virgem 500ml',
  },
  {
    id: 'basica',
    label: 'Cesta Básica BH',
    subtitle: 'Itens campeões de economia',
    badge: 'Econômica',
    text: '3 caixas de leite integral\n2 arroz branco 5kg\n1 feijao carioca 1kg\n1kg banana prata\n2 cafe 500g\n2 oleo de soja 900ml',
  },
];

export const SHOWCASE_CATEGORIES: Array<'Todos' | ShowcaseCategory> = [
  'Todos',
  'Hortifrúti',
  'Açougue & Peixes',
  'Laticínios & Frios',
  'Mercearia & Grãos',
  'Café & Matinais',
  'Padaria & Lanches',
  'Bebidas',
  'Limpeza',
  'Higiene & Casa',
];

function seed(
  id: string,
  name: string,
  unit: string,
  category: ShowcaseCategory,
  listLine: string
): ShowcaseProduct {
  return {
    id,
    name,
    unit,
    category,
    listLine,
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

export const FALLBACK_SHOWCASE_ITEMS: ShowcaseProduct[] = [
  // Hortifrúti (26)
  seed('banana-caturra', 'Banana Caturra (Nanica)', '1kg', 'Hortifrúti', '1kg banana caturra'),
  seed('banana-prata', 'Banana Prata', '1kg', 'Hortifrúti', '1kg banana prata'),
  seed('maca-gala', 'Maçã Gala / Fuji', '1kg', 'Hortifrúti', '1kg maçã'),
  seed('laranja-pera', 'Laranja Pera', '1kg', 'Hortifrúti', '1kg laranja pera'),
  seed('limao-taiti', 'Limão Taiti', '1kg', 'Hortifrúti', '1kg limao taiti'),
  seed('mamao-formosa', 'Mamão Formosa / Papaia', 'Unidade / Kg', 'Hortifrúti', '1 mamao'),
  seed('melancia', 'Melancia Inteira / Pedaço', 'Unidade / Pedaço', 'Hortifrúti', '1 pedaco melancia'),
  seed('melao-amarelo', 'Melão Amarelo', 'Unidade', 'Hortifrúti', '1 melao amarelo'),
  seed('abacaxi', 'Abacaxi Pérola', 'Unidade', 'Hortifrúti', '1 abacaxi perola'),
  seed('abacate', 'Abacate', 'Unidade / Kg', 'Hortifrúti', '1 abacate'),
  seed('manga-palmer', 'Manga Palmer / Tommy', '1kg', 'Hortifrúti', '1kg manga'),
  seed('uva-sem-semente', 'Uva Vitória / Thompson', 'Cumbuca 500g', 'Hortifrúti', '1 cacho uva'),
  seed('morango', 'Morango Fresco', 'Bandeja 250g', 'Hortifrúti', '1 bandeja morango'),
  seed('tomate-italiano', 'Tomate Italiano', '1kg', 'Hortifrúti', '1kg tomate'),
  seed('cebola-branca', 'Cebola Nacional', '1kg', 'Hortifrúti', '1kg cebola'),
  seed('alho-roxo', 'Alho Roxo', 'Pacote / Cabeça', 'Hortifrúti', '1 cabeca alho'),
  seed('batata-inglesa', 'Batata Lavada', '1kg', 'Hortifrúti', '1kg batata inglesa'),
  seed('batata-doce', 'Batata Doce Rosada', '1kg', 'Hortifrúti', '1kg batata doce'),
  seed('cenoura', 'Cenoura Extra', '1kg', 'Hortifrúti', '1kg cenoura'),
  seed('abobrinha', 'Abobrinha Italiana', '1kg', 'Hortifrúti', '1kg abobrinha italiana'),
  seed('chuchu', 'Chuchu', '1kg', 'Hortifrúti', '1kg chuchu'),
  seed('pimentao-verde', 'Pimentão Verde', 'Unidade / Kg', 'Hortifrúti', '1 pimentao verde'),
  seed('alface', 'Alface Americana / Crespa', 'Unidade', 'Hortifrúti', '1 alface americana'),
  seed('couve-manteiga', 'Couve Manteiga', 'Maço', 'Hortifrúti', '1 maco couve manteiga'),
  seed('brocolis', 'Brócolis Ninja', 'Unidade', 'Hortifrúti', '1 brocolis ninja'),
  seed('gengibre', 'Gengibre Fresco', '200g', 'Hortifrúti', '1 gengibre'),

  // Açougue & Peixes (16)
  seed('patinho-moido', 'Carne Moída Patinho', 'Pacote 500g', 'Açougue & Peixes', '500g carne moida patinho'),
  seed('acem-bovino', 'Acém Bovino em Cubos/Moído', '500g', 'Açougue & Peixes', '500g acem bovino'),
  seed('alcatra', 'Bife de Alcatra Bovina', '500g', 'Açougue & Peixes', '500g bife de alcatra'),
  seed('contrafile', 'Contrafilé Bovino', '1kg', 'Açougue & Peixes', '1kg contrafile bovino'),
  seed('coxao-mole', 'Coxão Mole Bovino', '500g', 'Açougue & Peixes', '500g coxao mole'),
  seed('costela-bovina', 'Costela Bovina', '1kg', 'Açougue & Peixes', '1kg costela bovina'),
  seed('peito-frango', 'Filé de Peito de Frango', 'Pacote 1kg', 'Açougue & Peixes', '1kg peito de frango sem osso'),
  seed('coxa-sobrecoxa', 'Coxa e Sobrecoxa de Frango', 'Pacote 1kg', 'Açougue & Peixes', '1kg coxa e sobrecoxa de frango'),
  seed('file-sassami', 'Filézinho Sassami de Frango', 'Pacote 1kg', 'Açougue & Peixes', '1kg filezinho sassami frango'),
  seed('lombo-suino', 'Lombo / Bisteca Suína', '500g', 'Açougue & Peixes', '500g lombo suino'),
  seed('pernil-suino', 'Pernil Suíno', '1kg', 'Açougue & Peixes', '1kg pernil suino'),
  seed('linguica-toscana', 'Linguiça Toscana Churrasco', 'Pacote 700g+', 'Açougue & Peixes', '1 linguica toscana'),
  seed('linguica-calabresa', 'Linguiça Calabresa Defumada', 'Pacote ~400g', 'Açougue & Peixes', '1 linguica calabresa'),
  seed('bacon-defumado', 'Bacon Defumado', 'Pacote ~250g', 'Açougue & Peixes', '200g bacon cubos'),
  seed('file-tilapia', 'Filé de Tilápia Congelado', 'Pacote 400g–800g', 'Açougue & Peixes', '500g file de tilapia'),
  seed('sardinha-atum', 'Atum Sólido / Ralado em Lata', 'Lata 170g', 'Açougue & Peixes', '1 lata atum'),

  // Laticínios & Frios (18)
  seed('leite-integral', 'Leite Integral UHT', 'Caixa 1L', 'Laticínios & Frios', '1 caixa de leite integral'),
  seed('leite-desnatado', 'Leite Desnatado UHT', 'Caixa 1L', 'Laticínios & Frios', '1 litro leite desnatado'),
  seed('leite-semidesnatado', 'Leite Semidesnatado / Zero Lactose', 'Caixa 1L', 'Laticínios & Frios', '1 caixa leite semidesnatado'),
  seed('ovos-brancos', 'Ovos Brancos Grande c/ 12', 'Cartela c/ 12 un.', 'Laticínios & Frios', '12 ovos'),
  seed('ovos-pente-30', 'Ovos Brancos Pente c/ 30', 'Pente c/ 30 un.', 'Laticínios & Frios', '30 ovos'),
  seed('queijo-minas', 'Queijo Minas Frescal', 'Peça ~300g', 'Laticínios & Frios', '300g queijo minas frescal'),
  seed('queijo-canastra', 'Queijo Minas Padrão / Meia Cura', 'Peça ~400g', 'Laticínios & Frios', '1 queijo minas padrao'),
  seed('mussarela', 'Queijo Muçarela Fatiado', 'Bandeja 200g', 'Laticínios & Frios', '200g queijo mussarela fatiado'),
  seed('parmesao-ralado', 'Queijo Parmesão Ralado', 'Pacote 50g', 'Laticínios & Frios', '1 queijo parmesao ralado'),
  seed('requeijao', 'Requeijão Cremoso Tradicional', 'Pote 200g', 'Laticínios & Frios', '1 pote requeijao tradicional'),
  seed('creme-ricota', 'Creme de Ricota Light', 'Pote 200g', 'Laticínios & Frios', '1 pote creme de ricota light'),
  seed('iogurte-natural', 'Iogurte Natural Desnatado', 'Pote 170g', 'Laticínios & Frios', '1 iogurte natural sem acucar'),
  seed('iogurte-grego', 'Iogurte Grego / Proteico', 'Pote', 'Laticínios & Frios', '1 iogurte grego'),
  seed('manteiga', 'Manteiga com Sal', 'Pote 200g', 'Laticínios & Frios', '1 manteiga com sal 200g'),
  seed('margarina', 'Margarina Cremosa com Sal', 'Pote 500g', 'Laticínios & Frios', '1 margarina 500g'),
  seed('creme-de-leite', 'Creme de Leite UHT', 'Caixinha 200g', 'Laticínios & Frios', '1 creme de leite 200g'),
  seed('presunto-cozido', 'Presunto Cozido Fatiado', 'Bandeja 200g', 'Laticínios & Frios', '200g presunto cozido fatiado'),
  seed('peito-peru', 'Peito de Peru Defumado', 'Bandeja 200g', 'Laticínios & Frios', '200g peito de peru fatiado'),

  // Mercearia & Grãos (22)
  seed('arroz-5kg', 'Arroz Branco Tipo 1', 'Pacote 5kg', 'Mercearia & Grãos', '1 arroz branco 5kg'),
  seed('arroz-integral', 'Arroz Integral Tipo 1', 'Pacote 1kg', 'Mercearia & Grãos', '1 arroz integral 1kg'),
  seed('feijao-carioca', 'Feijão Carioca Tipo 1', 'Pacote 1kg', 'Mercearia & Grãos', '1 feijao carioca 1kg'),
  seed('feijao-preto', 'Feijão Preto Tipo 1', 'Pacote 1kg', 'Mercearia & Grãos', '1 feijao preto 1kg'),
  seed('azeite-500ml', 'Azeite Extra Virgem', 'Vidro 500ml', 'Mercearia & Grãos', '1 azeite extra virgem 500ml'),
  seed('oleo-soja', 'Óleo de Soja', 'Garrafa 900ml', 'Mercearia & Grãos', '1 oleo de soja 900ml'),
  seed('macarrao-espaguete', 'Macarrão Espaguete', 'Pacote 500g', 'Mercearia & Grãos', '1 macarrao espaguete 500g'),
  seed('macarrao-parafuso', 'Macarrão Parafuso / Penne', 'Pacote 500g', 'Mercearia & Grãos', '1 macarrao parafuso 500g'),
  seed('molho-tomate', 'Molho de Tomate Tradicional', 'Sachê 300g', 'Mercearia & Grãos', '1 molho de tomate'),
  seed('extrato-tomate', 'Extrato de Tomate Concentrado', 'Pote / Lata', 'Mercearia & Grãos', '1 extrato de tomate'),
  seed('farinha-trigo', 'Farinha de Trigo Tradicional', 'Pacote 1kg', 'Mercearia & Grãos', '1kg farinha de trigo'),
  seed('farinha-mandioca', 'Farinha de Mandioca Torrada', 'Pacote 500g–1kg', 'Mercearia & Grãos', '1 farinha de mandioca'),
  seed('fuba-mimoso', 'Fubá Mimoso', 'Pacote 500g–1kg', 'Mercearia & Grãos', '1 fuba mimoso'),
  seed('milho-verde', 'Milho Verde em Conserva', 'Lata 170g', 'Mercearia & Grãos', '1 lata milho verde'),
  seed('ervilha-conserva', 'Ervilha em Conserva', 'Lata 170g', 'Mercearia & Grãos', '1 lata ervilha'),
  seed('batata-palha', 'Batata Palha Tradicional', 'Pacote', 'Mercearia & Grãos', '1 pacote batata palha'),
  seed('sal-refinado', 'Sal Refinado Iodado', 'Pacote 1kg', 'Mercearia & Grãos', '1kg sal refinado'),
  seed('maionese', 'Maionese Tradicional', 'Pote 500g', 'Mercearia & Grãos', '1 maionese 500g'),
  seed('ketchup', 'Ketchup Tradicional', 'Frasco', 'Mercearia & Grãos', '1 ketchup tradicional'),
  seed('shoyu', 'Molho Shoyu Tradicional', 'Frasco 150ml+', 'Mercearia & Grãos', '1 molho shoyu'),
  seed('leite-condensado', 'Leite Condensado Integral', 'Caixinha 395g', 'Mercearia & Grãos', '1 leite condensado 395g'),
  seed('gelatina-po', 'Gelatina em Pó Sabores', 'Caixinha 20g', 'Mercearia & Grãos', '1 gelatina em po sabores'),

  // Café & Matinais (14)
  seed('cafe-500g', 'Café Torrado e Moído 500g', 'Pacote 500g', 'Café & Matinais', '1 cafe 500g'),
  seed('cafe-soluvel', 'Café Solúvel Tradicional', 'Sachê / Vidro', 'Café & Matinais', '1 cafe soluvel'),
  seed('acucar-cristal', 'Açúcar Cristal', 'Pacote 5kg', 'Café & Matinais', '1 acucar cristal 5kg'),
  seed('acucar-refinado', 'Açúcar Refinado', 'Pacote 1kg', 'Café & Matinais', '1kg acucar refinado'),
  seed('achocolatado', 'Achocolatado em Pó', 'Lata / Sachê 370g+', 'Café & Matinais', '1 achocolatado em po'),
  seed('cacau-100', 'Cacau em Pó 100%', 'Pacote 200g', 'Café & Matinais', '1 pacote cacau em po 100%'),
  seed('leite-em-po', 'Leite em Pó Integral', 'Lata / Pacote 400g', 'Café & Matinais', '1 pacote leite em po 400g'),
  seed('aveia-flocos', 'Aveia em Flocos', 'Caixa / Pacote', 'Café & Matinais', '1 aveia em flocos'),
  seed('granola', 'Granola Tradicional', 'Pacote', 'Café & Matinais', '1 granola tradicional'),
  seed('tapioca', 'Goma de Tapioca Hidratada', 'Pacote 500g', 'Café & Matinais', '500g goma de tapioca'),
  seed('flocao-milho', 'Flocão de Milho (Cuscuz)', 'Pacote 500g', 'Café & Matinais', '1 pacote flocao de milho'),
  seed('semente-chia', 'Semente de Chia', 'Pacote', 'Café & Matinais', '1 pacote semente de chia'),
  seed('castanha-para', 'Castanha do Pará', 'Pacote 100g+', 'Café & Matinais', '100g castanha do para'),
  seed('goiabada', 'Goiabada Cascão', 'Pacote 300g', 'Café & Matinais', '1 goiabada cascao 300g'),

  // Padaria & Lanches (14)
  seed('pao-forma-tradicional', 'Pão de Forma Tradicional', 'Pacote ~400g', 'Padaria & Lanches', '1 pacote pao de forma tradicional'),
  seed('pao-integral', 'Pão de Forma Integral', 'Pacote ~400g', 'Padaria & Lanches', '1 pacote pao de forma integral'),
  seed('rap10', 'Wrap Integral Rap10', 'Pacote', 'Padaria & Lanches', '1 pacote wrap integral rap10'),
  seed('pao-hamburguer', 'Pão de Hambúrguer', 'Pacote', 'Padaria & Lanches', '1 pacote pao de hamburguer'),
  seed('pao-hotdog', 'Pão de Hot Dog', 'Pacote', 'Padaria & Lanches', '1 pacote pao de hot dog'),
  seed('pao-queijo-cong', 'Pão de Queijo Congelado', 'Pacote', 'Padaria & Lanches', '1 pacote pao de queijo congelado'),
  seed('biscoito-maisena', 'Biscoito Maisena', 'Pacote', 'Padaria & Lanches', '1 pacote biscoito maisena'),
  seed('biscoito-cream-cracker', 'Biscoito Água e Sal / Cream Cracker', 'Pacote', 'Padaria & Lanches', '1 pacote biscoito cream cracker'),
  seed('biscoito-polvilho', 'Biscoito de Polvilho Mineiro', 'Pacote', 'Padaria & Lanches', '1 pacote biscoito de polvilho'),
  seed('torrada', 'Torrada Tradicional / Integral', 'Pacote 142g+', 'Padaria & Lanches', '1 pacote torrada tradicional'),
  seed('chocolate-barra', 'Chocolate em Barra', 'Barra 80g–90g', 'Padaria & Lanches', '1 chocolate barra'),
  seed('coco-ralado', 'Coco Ralado', 'Pacote 100g', 'Padaria & Lanches', '1 pacote coco ralado 100g'),
  seed('doce-de-leite', 'Doce de Leite Mineiro', 'Pote 400g', 'Padaria & Lanches', '1 doce de leite 400g'),
  seed('salsicha-hotdog', 'Salsicha Hot Dog', 'Pacote 500g', 'Padaria & Lanches', '500g salsicha hot dog'),

  // Bebidas (14)
  seed('agua-mineral-15l', 'Água Mineral Sem Gás 1,5L', 'Garrafa 1,5L', 'Bebidas', '1 agua mineral sem gas 1,5l'),
  seed('agua-com-gas', 'Água Mineral Com Gás 500ml', 'Garrafa 500ml', 'Bebidas', '1 agua mineral com gas 500ml'),
  seed('agua-coco', 'Água de Coco 1L', 'Caixa 1L', 'Bebidas', '1 agua de coco 1l'),
  seed('suco-uva-integral', 'Suco de Uva Integral 1L–1,5L', 'Garrafa', 'Bebidas', '1 suco de uva integral'),
  seed('suco-laranja', 'Suco de Laranja Integral', 'Garrafa 900ml–1L', 'Bebidas', '1 suco de laranja integral'),
  seed('coca-cola-2l', 'Refrigerante Cola 2L', 'Garrafa 2L', 'Bebidas', '1 coca cola 2l'),
  seed('guarana-2l', 'Refrigerante Guaraná 2L', 'Garrafa 2L', 'Bebidas', '1 guarana antarctica 2l'),
  seed('cerveja-pilsen', 'Cerveja Pilsen / Puro Malte Lata', 'Lata 350ml', 'Bebidas', '6 cerveja lata 350ml'),
  seed('cerveja-heineken', 'Cerveja Long Neck 330ml', 'Garrafa 330ml', 'Bebidas', '6 cerveja long neck'),
  seed('vinho-tinto', 'Vinho Tinto Seco 750ml', 'Garrafa 750ml', 'Bebidas', '1 vinho tinto 750ml'),
  seed('energetico', 'Energético Lata 250ml–473ml', 'Lata', 'Bebidas', '1 energetico lata'),
  seed('cha-mate', 'Chá Mate Gelado 1,5L', 'Garrafa 1,5L', 'Bebidas', '1 cha mate 1,5l'),
  seed('whey-bebida', 'Bebida Láctea Proteica (15g–24g)', 'Caixinha 250ml', 'Bebidas', '1 bebida proteica yo pro'),
  seed('leite-vegetal', 'Bebida Vegetal Aveia / Amêndoa 1L', 'Caixa 1L', 'Bebidas', '1 leite vegetal 1l'),

  // Limpeza (14)
  seed('detergente', 'Detergente Líquido Neutro', 'Frasco 500ml', 'Limpeza', '1 detergente liquido neutro 500ml'),
  seed('sabao-liquido', 'Sabão Líquido Lava-Roupas 3L', 'Galão 3L', 'Limpeza', '1 sabao liquido lava roupas 3l'),
  seed('sabao-em-po', 'Sabão em Pó 1,6kg–2,2kg', 'Caixa / Sachê', 'Limpeza', '1 sabao em po 1,6kg'),
  seed('amaciante', 'Amaciante Concentrado / 2L', 'Frasco', 'Limpeza', '1 amaciante de roupas'),
  seed('agua-sanitaria', 'Água Sanitária 2L', 'Frasco 2L', 'Limpeza', '1 agua sanitaria 2l'),
  seed('desinfetante', 'Desinfetante Perfumado 2L', 'Frasco 2L', 'Limpeza', '1 desinfetante 2l'),
  seed('multiuso', 'Limpador Multiuso 500ml', 'Frasco 500ml', 'Limpeza', '1 limpador multiuso 500ml'),
  seed('alcool-limpeza', 'Álcool Líquido / Gel 70% / 46%', 'Frasco 500ml–1L', 'Limpeza', '1 alcool limpeza 1l'),
  seed('esponja-louca', 'Esponja de Louça Dupla Face', 'Pacote c/ 3–4 un.', 'Limpeza', '1 pacote esponja de louca'),
  seed('la-de-aco', 'Lã de Aço Bombril', 'Pacote c/ 8 un.', 'Limpeza', '1 bombril la de aco'),
  seed('saco-lixo-50l', 'Saco de Lixo 50L', 'Rolo', 'Limpeza', '1 rolo saco de lixo 50l'),
  seed('saco-lixo-100l', 'Saco de Lixo 100L Reforçado', 'Rolo', 'Limpeza', '1 rolo saco de lixo 100l'),
  seed('inseticida', 'Inseticida Aerosol', 'Tubo 360ml+', 'Limpeza', '1 inseticida aerosol'),
  seed('tira-manchas', 'Tira-Manchas em Pó / Líquido', 'Pote / Frasco', 'Limpeza', '1 tira manchas vanish'),

  // Higiene & Casa (12)
  seed('papel-higienico', 'Papel Higiênico Folha Dupla c/ 12', 'Pacote c/ 12 rolos', 'Higiene & Casa', '1 papel higienico folha dupla 12 rolos'),
  seed('papel-toalha', 'Papel Toalha Multiuso', 'Pacote c/ 2 rolos', 'Higiene & Casa', '1 papel toalha 2 rolos'),
  seed('guardanapo', 'Guardanapo de Papel', 'Pacote c/ 50 un.', 'Higiene & Casa', '1 guardanapo de papel'),
  seed('sabonete', 'Sabonete em Barra', 'Unidade / Pack', 'Higiene & Casa', '4 sabonete em barra'),
  seed('creme-dental', 'Creme Dental 90g', 'Tubo 90g', 'Higiene & Casa', '2 creme dental 90g'),
  seed('escova-dental', 'Escova Dental Macia', 'Unidade / Pack', 'Higiene & Casa', '1 escova dental'),
  seed('fio-dental', 'Fio Dental 50m–100m', 'Unidade', 'Higiene & Casa', '1 fio dental'),
  seed('shampoo', 'Shampoo Uso Diário 325ml–400ml', 'Frasco', 'Higiene & Casa', '1 shampoo 400ml'),
  seed('condicionador', 'Condicionador 325ml–400ml', 'Frasco', 'Higiene & Casa', '1 condicionador 400ml'),
  seed('desodorante', 'Desodorante Aerosol Antitranspirante', 'Frasco 150ml', 'Higiene & Casa', '1 desodorante aerosol'),
  seed('papel-aluminio', 'Papel Alumínio Rolo 7,5m', 'Rolo', 'Higiene & Casa', '1 papel aluminio'),
  seed('filme-pvc', 'Filme PVC Esticável', 'Rolo 15m–30m', 'Higiene & Casa', '1 filme pvc'),
];
