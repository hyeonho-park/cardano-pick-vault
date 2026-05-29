import type { Metadata } from 'next';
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
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
