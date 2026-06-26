import type { MarketSummary } from '../types';

interface MarketCardProps {
  market: MarketSummary;
}

export function MarketCard({ market }: MarketCardProps) {
  const totalPool = market.outcomeOptions.reduce((sum, option) => sum + option.poolAda, 0);
  const visibleOptions = market.outcomeOptions.slice(0, 3);

  return (
    <article className="market-card">
      <div className="market-meta">
        <span className="pill">{market.category}</span>
        <span className="pill">{market.status}</span>
      </div>

      <h3>{market.title}</h3>
      <p>{market.description}</p>

      <div className="outcome-pool-list">
        {visibleOptions.map((option) => {
          const percent = totalPool === 0 ? 0 : Math.round((option.poolAda / totalPool) * 100);

          return (
            <div className="pool" key={option.id}>
              <span>{option.label}</span>
              <strong>{option.poolAda} ADA</strong>
              <span>{percent}% pool share</span>
            </div>
          );
        })}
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
        {market.status === 'open' ? (
          <a className="secondary-button" href={`/markets/${market.id}?action=deposit`}>
            Deposit
          </a>
        ) : market.status === 'completed' ? (
          <a className="secondary-button" href={`/markets/${market.id}`}>
            View receipt
          </a>
        ) : (
          <a className="secondary-button" href={`/markets/${market.id}`}>
            Open details
          </a>
        )}
      </div>
    </article>
  );
}
