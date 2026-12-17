export type ShowcaseCategory =
  | 'Laticínios & Ovos'
  | 'Açougue'
  | 'Hortifrúti'
  | 'Mercearia & Café'
  | 'Padaria & Lanches'
  | 'Limpeza & Bebidas';

export interface ShowcaseProduct {
  id: string;
  name: string;
  unit: string;
  category: ShowcaseCategory;
  listLine: string;
  imageUrl: string | null;
  minPriceCents: number | null;
  maxPriceCents: number | null;
  sampleBrand: string | null;
  sampleName: string | null;
  storeName: string | null;
  discountPercent?: number;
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
    text: '1kg banana prata\n1kg maca\n1kg laranja pera\n1 bandeja morango\n1kg tomate\n1kg cebola\n1kg batata inglesa\n1 alface americana\n1 maco couve manteiga\n1 cenoura',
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
    text: '1 pacote wrap integral rap10\n1 pacote pao de forma integral\n1 pote creme de ricota light\n200g queijo mussarela fatiado\n200g peito de peru fatiado\n4 iogurte natural sem acucar\n1 aveia em flocos\n1kg maca\n100g castanha do para',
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
  'Laticínios & Ovos',
  'Açougue',
  'Hortifrúti',
  'Mercearia & Café',
  'Padaria & Lanches',
  'Limpeza & Bebidas',
];

export const FALLBACK_SHOWCASE_ITEMS: ShowcaseProduct[] = [
  { id: 'leite-integral', name: 'Leite Integral UHT', unit: 'Caixa 1L', category: 'Laticínios & Ovos', listLine: '1 caixa de leite integral', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'leite-desnatado', name: 'Leite Desnatado UHT', unit: 'Caixa 1L', category: 'Laticínios & Ovos', listLine: '1 litro leite desnatado', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'ovos-brancos', name: 'Ovos Brancos', unit: 'Cartela c/ 12 un.', category: 'Laticínios & Ovos', listLine: '12 ovos', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'queijo-minas', name: 'Queijo Minas Frescal', unit: 'Peça ~300g', category: 'Laticínios & Ovos', listLine: '300g queijo minas frescal', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'mussarela', name: 'Queijo Muçarela Fatiado', unit: 'Bandeja 200g', category: 'Laticínios & Ovos', listLine: '200g queijo mussarela fatiado', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'requeijao', name: 'Requeijão Cremoso', unit: 'Pote 200g', category: 'Laticínios & Ovos', listLine: '1 pote requeijao tradicional', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'creme-ricota', name: 'Creme de Ricota Light', unit: 'Pote 200g', category: 'Laticínios & Ovos', listLine: '1 pote creme de ricota light', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'iogurte-natural', name: 'Iogurte Natural Desnatado', unit: 'Pote 170g', category: 'Laticínios & Ovos', listLine: '1 iogurte natural sem acucar', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'manteiga', name: 'Manteiga com Sal', unit: 'Pote 200g', category: 'Laticínios & Ovos', listLine: '1 manteiga com sal 200g', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'patinho-moido', name: 'Carne Moída Patinho', unit: 'Pacote 500g', category: 'Açougue', listLine: '500g carne moida patinho', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'peito-frango', name: 'Peito de Frango Sem Osso', unit: 'Pacote 1kg', category: 'Açougue', listLine: '1kg peito de frango sem osso', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'alcatra', name: 'Bife de Alcatra Bovina', unit: 'Bandeja ~500g', category: 'Açougue', listLine: '500g bife de alcatra', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'peito-peru', name: 'Peito de Peru Defumado', unit: 'Bandeja 200g', category: 'Açougue', listLine: '200g peito de peru fatiado', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'banana-prata', name: 'Banana Prata', unit: '1kg', category: 'Hortifrúti', listLine: '1kg banana prata', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'maca-fuji', name: 'Maçã Gala / Fuji', unit: '1kg', category: 'Hortifrúti', listLine: '1kg maca', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'laranja-pera', name: 'Laranja Pera', unit: '1kg', category: 'Hortifrúti', listLine: '1kg laranja pera', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'morango', name: 'Morango Bandeja', unit: 'Bandeja 250g', category: 'Hortifrúti', listLine: '1 bandeja morango', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'tomate-italiano', name: 'Tomate Italiano', unit: '1kg', category: 'Hortifrúti', listLine: '1kg tomate', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'cebola-branca', name: 'Cebola Nacional', unit: '1kg', category: 'Hortifrúti', listLine: '1kg cebola', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'batata-inglesa', name: 'Batata Lavada', unit: '1kg', category: 'Hortifrúti', listLine: '1kg batata inglesa', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'arroz-5kg', name: 'Arroz Branco Tipo 1', unit: 'Pacote 5kg', category: 'Mercearia & Café', listLine: '1 arroz branco 5kg', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'feijao-carioca', name: 'Feijão Carioca Tipo 1', unit: 'Pacote 1kg', category: 'Mercearia & Café', listLine: '1 feijao carioca 1kg', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'cafe-500g', name: 'Café Torrado e Moído', unit: 'Pacote 500g', category: 'Mercearia & Café', listLine: '1 cafe 500g', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'azeite-500ml', name: 'Azeite Extra Virgem', unit: 'Vidro 500ml', category: 'Mercearia & Café', listLine: '1 azeite extra virgem 500ml', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'oleo-soja', name: 'Óleo de Soja', unit: 'Garrafa 900ml', category: 'Mercearia & Café', listLine: '1 oleo de soja 900ml', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'macarrao-espaguete', name: 'Macarrão Espaguete', unit: 'Pacote 500g', category: 'Mercearia & Café', listLine: '1 macarrao espaguete 500g', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'molho-tomate', name: 'Molho de Tomate Tradicional', unit: 'Sachê 300g', category: 'Mercearia & Café', listLine: '1 molho de tomate', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'pao-integral', name: 'Pão de Forma Integral', unit: 'Pacote ~400g', category: 'Padaria & Lanches', listLine: '1 pacote pao de forma integral', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'rap10', name: 'Wrap Integral Rap10', unit: 'Pacote', category: 'Padaria & Lanches', listLine: '1 pacote wrap integral rap10', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'aveia-flocos', name: 'Aveia em Flocos', unit: 'Pacote 165g+', category: 'Padaria & Lanches', listLine: '1 aveia em flocos', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'tapioca', name: 'Goma de Tapioca', unit: 'Pacote 500g', category: 'Padaria & Lanches', listLine: '500g goma de tapioca', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'detergente', name: 'Detergente Líquido Neutro', unit: 'Frasco 500ml', category: 'Limpeza & Bebidas', listLine: '1 detergente liquido neutro 500ml', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
  { id: 'papel-higienico', name: 'Papel Higiênico Folha Dupla', unit: 'Pacote c/ 12 rolos', category: 'Limpeza & Bebidas', listLine: '1 papel higienico folha dupla 12 rolos', imageUrl: null, minPriceCents: null, maxPriceCents: null, sampleBrand: null, sampleName: null, storeName: null },
];
