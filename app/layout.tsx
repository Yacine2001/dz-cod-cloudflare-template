import type { Metadata } from 'next';
import MarketingPixels from '@/components/MarketingPixels';
import './globals.css';

export const metadata: Metadata = {
  title: 'DAR — La mode d’ici',
  description: 'Mode contemporaine, pensée en Algérie. Livraison partout en Algérie avec paiement à la livraison.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body><MarketingPixels />{children}</body></html>;
}
