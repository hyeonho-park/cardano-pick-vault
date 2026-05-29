import type { MarketSummary } from '../types';

interface MarketCardProps {
  market: MarketSummary;
}

export function MarketCard({ market }: MarketCardProps) {
  const totalPool = market.yesPoolAda + market.noPoolAda;
  const yesPercent = totalPool === 0 ? 0 : Math.round((market.yesPoolAda / totalPool) * 100);
  const noPercent = 100 - yesPercent;

  return (
    <article className="market-card">
      <div className="market-meta">
        <span className="pill">{market.category}</span>
        <span className="pill">{market.status}</span>
      </div>

      <h3>{market.title}</h3>
      <p>{market.description}</p>

      <div className="pool-row">
        <div className="pool">
          <span>YES pool</span>
          <strong>{market.yesPoolAda} ADA</strong>
          <span>{yesPercent}% implied</span>
        </div>
        <div className="pool">
          <span>NO pool</span>
          <strong>{market.noPoolAda} ADA</strong>
          <span>{noPercent}% implied</span>
        </div>
      </div>

      <div className="metric-row">
        <div className="metric">
          <span>Prize draw</span>
          <strong>{market.prizePoolAda} ADA</strong>
        </div>
        <div className="metric">
          <span>Tickets</span>
          <strong>{market.ticketCount}</strong>
        </div>
      </div>

      <div className="card-actions">
        <a className="primary-button" href={`/markets/${market.id}`}>
          Open
        </a>
        <a className="secondary-button" href={`/markets/${market.id}?action=deposit`}>
          Deposit
        </a>
      </div>
    </article>
  );
}
