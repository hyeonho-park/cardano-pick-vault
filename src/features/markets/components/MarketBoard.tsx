import type { MarketSummary } from '../types';
import { MarketCard } from './MarketCard';

interface MarketBoardProps {
  markets: MarketSummary[];
}

export function MarketBoard({ markets }: MarketBoardProps) {
  return (
    <section id="markets">
      <div className="section-header">
        <div>
          <p className="eyebrow">MVP markets</p>
          <h2>Outcome pools</h2>
          <p>Preview testnet에서 검증할 시장과 sponsor prize pool입니다.</p>
        </div>
        <a className="primary-button" href="/markets/new">
          Create market
        </a>
      </div>

      <div className="market-grid">
        {markets.map((market) => (
          <MarketCard key={market.id} market={market} />
        ))}
      </div>
    </section>
  );
}
