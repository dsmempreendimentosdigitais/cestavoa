import type { Metadata, Viewport } from 'next';
import { AnalyticsScripts } from '../components/AnalyticsScripts';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://cestavoa.com.br'),
  title: 'cestavoa — Sua compra da semana no mercado mais barato de BH',
  description:
    'Compare sua lista de compras no Atacadão, Apoio Entrega e Super Nosso por CEP em BH e abra o carrinho já preenchido em 60 segundos.',
  manifest: '/manifest.json',
  openGraph: {
    title: 'cestavoa — Sua compra da semana no mercado mais barato de BH',
    description:
      'Compare sua lista de compras no Atacadão, Apoio Entrega e Super Nosso por CEP em BH e abra o carrinho já preenchido em 60 segundos.',
    url: 'https://cestavoa.com.br',
    siteName: 'Cestavoa',
    locale: 'pt_BR',
    type: 'website',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Cesta Voa — Comparador de Supermercados em BH',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'cestavoa — Sua compra da semana no mercado mais barato de BH',
    description:
      'Compare sua lista de compras no Atacadão, Apoio Entrega e Super Nosso por CEP em BH e abra o carrinho já preenchido em 60 segundos.',
    images: ['/og-image.png'],
  },
};

export const viewport: Viewport = {
  themeColor: '#15803D',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body suppressHydrationWarning className="antialiased min-h-screen">
        {children}
        <AnalyticsScripts />
      </body>
    </html>
  );
}
