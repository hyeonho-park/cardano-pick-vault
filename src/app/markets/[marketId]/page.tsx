import { notFound } from 'next/navigation';
import { MarketActionPanel } from '@/features/markets/components/MarketActionPanel';
import { sampleMarkets } from '@/features/markets/sample-data';
import { WalletConnect } from '@/features/wallet/components/WalletConnect';

interface MarketDetailPageProps {
  params: Promise<{
    marketId: string;
  }>;
}

export function generateStaticParams() {
  return sampleMarkets.map((market) => ({
    marketId: market.id,
  }));
}

export default async function MarketDetailPage({ params }: MarketDetailPageProps) {
  const { marketId } = await params;
  const market = sampleMarkets.find((candidate) => candidate.id === marketId);

  if (!market) {
    notFound();
  }

  const totalPool = market.outcomeOptions.reduce((sum, option) => sum + option.poolAda, 0);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">{market.category}</p>
          <h1>{market.title}</h1>
        </div>
        <div className="topbar-actions">
          <a className="ghost-button" href="/">
            Back
          </a>
          <WalletConnect />
        </div>
      </header>

      <section className="detail-layout">
        <article className="detail-main">
          <p>{market.description}</p>

          <div className="metric-row detail-metrics">
            <div className="metric">
              <span>Total outcome pool</span>
              <strong>{totalPool} ADA</strong>
            </div>
            <div className="metric">
              <span>Sponsor prize</span>
              <strong>{market.prizePoolAda} ADA</strong>
            </div>
            <div className="metric">
              <span>Tickets</span>
              <strong>{market.ticketCount}</strong>
            </div>
            <div className="metric">
              <span>Status</span>
              <strong>{market.status}</strong>
            </div>
          </div>

          <div className="outcome-pool-list">
            {market.outcomeOptions.map((option) => (
              <div className="pool tall" key={option.id}>
                <span>{option.label}</span>
                <strong>{option.poolAda} ADA</strong>
                <p>Claimable option if oracle finalizes this result.</p>
              </div>
            ))}
          </div>
        </article>

        <MarketActionPanel market={market} />
      </section>
    </main>
  );
}
