'use client';

import { useEffect, useMemo, useState } from 'react';
import type { CompletedMarketReceipt, MarketSummary } from '../types';
import { MarketCard } from './MarketCard';
import type { ChainMarketSummary } from '../services/marketLookupService';
import { fetchMarketHistory } from '../services/marketHistoryClient';

interface MarketBoardProps {
  markets: MarketSummary[];
}

export function MarketBoard({ markets }: MarketBoardProps) {
  const [chainMarkets, setChainMarkets] = useState<ChainMarketSummary[]>([]);
  const [verifiedReceipts, setVerifiedReceipts] = useState<CompletedMarketReceipt[]>([]);
  const [chainLookupError, setChainLookupError] = useState<string | null>(null);
  const [isLoadingChainMarkets, setIsLoadingChainMarkets] = useState(true);
  const visibleMarkets = useMemo(
    () => [
      ...chainMarkets,
      ...verifiedReceipts.filter(
        (receipt) => !chainMarkets.some((chainMarket) => chainMarket.id === receipt.id),
      ),
      ...markets.filter(
        (market) =>
          !chainMarkets.some((chainMarket) => chainMarket.id === market.id) &&
          !verifiedReceipts.some((receipt) => receipt.id === market.id),
      ),
    ],
    [chainMarkets, markets, verifiedReceipts],
  );

  useEffect(() => {
    let isMounted = true;

    void Promise.allSettled([
      import('../services/marketLookupService').then(({ listOnChainMarkets }) => listOnChainMarkets()),
      fetchMarketHistory(),
    ])
      .then(([chainResult, historyResult]) => {
        if (!isMounted) {
          return;
        }

        if (chainResult.status === 'fulfilled') {
          setChainMarkets(chainResult.value);
        }

        if (historyResult.status === 'fulfilled') {
          setVerifiedReceipts(historyResult.value.receipts);
        }

        const errors = [chainResult, historyResult]
          .filter((result) => result.status === 'rejected')
          .map((result) => result.reason)
          .map((reason) => (reason instanceof Error ? reason.message : String(reason)));

        setChainLookupError(errors.length > 0 ? errors.join(' ') : null);
        setIsLoadingChainMarkets(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <section id="markets">
      <div className="section-header">
        <div>
          <p className="eyebrow">MVP markets</p>
          <h2>Outcome pools</h2>
          <p>
            {isLoadingChainMarkets
              ? 'Preview script UTxO에서 온체인 시장을 읽는 중입니다.'
              : 'Live UTxO와 검증된 Preview receipt를 함께 보여줍니다.'}
          </p>
          {chainLookupError ? <p className="panel-error">{chainLookupError}</p> : null}
        </div>
        <a className="primary-button" href="/markets/new">
          Create market
        </a>
      </div>

      <div className="market-grid">
        {visibleMarkets.map((market) => (
          <MarketCard key={market.id} market={market} />
        ))}
      </div>
    </section>
  );
}
