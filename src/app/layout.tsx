import type { Metadata } from 'next';
import { WalletProvider } from '@/features/wallet/components/WalletProvider';
import './styles.css';

export const metadata: Metadata = {
  title: 'Outcome Draw Escrow',
  description: 'Cardano outcome escrow with sponsor-funded participation rewards',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body>
        <WalletProvider>{children}</WalletProvider>
      </body>
    </html>
  );
}
