'use client';

import { useEffect, useMemo, useState } from 'react';
import { WalletConnect } from '@/features/wallet/components/WalletConnect';
import type { CompletedMarketReceipt, MarketSummary } from '../types';
import { MarketActionPanel } from './MarketActionPanel';
import type { ChainMarketSummary } from '../services/marketLookupService';
import { fetchCompletedMarketReceipt } from '../services/marketHistoryClient';

interface MarketDetailViewProps {
  initialMarket: MarketSummary | null;
  marketId: string;
}

export function MarketDetailView({ initialMarket, marketId }: MarketDetailViewProps) {
  const [chainMarket, setChainMarket] = useState<ChainMarketSummary | null>(null);
  const [historyReceipt, setHistoryReceipt] = useState<CompletedMarketReceipt | null>(
    isCompletedMarketReceipt(initialMarket) ? initialMarket : null,
  );
  const [isLoadingChainMarket, setIsLoadingChainMarket] = useState(false);
  const [chainLookupError, setChainLookupError] = useState<string | null>(null);
  const [chainLookupVersion, setChainLookupVersion] = useState(0);
  const verifiedReceipt = historyReceipt ?? (isCompletedMarketReceipt(initialMarket) ? initialMarket : null);
  const market = chainMarket ?? verifiedReceipt ?? initialMarket;
  const totalPool = useMemo(
    () => market?.outcomeOptions.reduce((sum, option) => sum + option.poolAda, 0) ?? 0,
    [market],
  );

  useEffect(() => {
    let isMounted = true;
    setIsLoadingChainMarket(true);
    setChainLookupError(null);

    void Promise.allSettled([
      import('../services/marketLookupService').then(({ findOnChainMarket }) => findOnChainMarket(marketId)),
      fetchCompletedMarketReceipt(marketId),
    ])
      .then(([chainResult, historyResult]) => {
        if (!isMounted) {
          return;
        }

        if (chainResult.status === 'fulfilled') {
          setChainMarket(chainResult.value);
        }

        if (historyResult.status === 'fulfilled') {
          setHistoryReceipt(historyResult.value);
        }

        const errors = [chainResult, historyResult]
          .filter((result) => result.status === 'rejected')
          .map((result) => result.reason)
          .map((reason) => (reason instanceof Error ? reason.message : String(reason)));

        setChainLookupError(errors.length > 0 ? errors.join(' ') : null);
        setIsLoadingChainMarket(false);
      });

    return () => {
      isMounted = false;
    };
  }, [chainLookupVersion, marketId]);

  if (!market && isLoadingChainMarket) {
    return (
      <main className="app-shell">
        <p className="eyebrow">Loading market</p>
        <h1>{marketId}</h1>
      </main>
    );
  }

  if (!market) {
    return (
      <main className="app-shell">
        <header className="topbar">
          <div>
            <p className="eyebrow">Market not found</p>
            <h1>{marketId}</h1>
            {chainLookupError ? <p>{chainLookupError}</p> : null}
          </div>
          <a className="ghost-button" href="/">
            Back
          </a>
        </header>
      </main>
    );
  }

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

          {chainMarket ? (
            <div className="draft-preview prepared-output">
              <strong>Preview chain output</strong>
              <span>Tx hash: {chainMarket.txHash}</span>
              <span>Script address: {chainMarket.scriptAddress}</span>
            </div>
          ) : null}

          {!chainMarket && verifiedReceipt ? (
            <div className="draft-preview prepared-output">
              <strong>Verified Preview receipt</strong>
              <span>Settlement: {verifiedReceipt.settlement}</span>
              <span>Verified at: {verifiedReceipt.verifiedAt}</span>
              <span>Script address: {verifiedReceipt.scriptAddress}</span>
              <span>{verifiedReceipt.chainState}</span>
            </div>
          ) : null}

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

          {market.winningOptionId ? (
            <div className="draft-preview prepared-output">
              <strong>Resolved outcome</strong>
              <span>Winning option: {market.winningOptionId}</span>
              {market.randomnessHex ? <span>Randomness: {market.randomnessHex}</span> : null}
            </div>
          ) : null}

          <div className="outcome-pool-list">
            {market.outcomeOptions.map((option) => (
              <div className="pool tall" key={option.id}>
                <span>{option.label}</span>
                <strong>{option.poolAda} ADA</strong>
                <p>Claimable option if oracle finalizes this result.</p>
              </div>
            ))}
          </div>

          {!chainMarket && verifiedReceipt ? (
            <div className="receipt-list">
              <h2>Preview transaction history</h2>
              {verifiedReceipt.transactions.map((transaction) => (
                <div className="receipt-row" key={`${transaction.label}-${transaction.txHash}`}>
                  <div>
                    <strong>{transaction.label}</strong>
                    {transaction.participant ? <span>{transaction.participant}</span> : null}
                    {transaction.amountAda ? <span>{transaction.amountAda} ADA</span> : null}
                  </div>
                  <span>{transaction.txHash}</span>
                </div>
              ))}
            </div>
          ) : null}
        </article>

        <MarketActionPanel
          market={market}
          onMarketChanged={() => setChainLookupVersion((currentVersion) => currentVersion + 1)}
        />
      </section>
    </main>
  );
}

function isCompletedMarketReceipt(market: MarketSummary | null): market is CompletedMarketReceipt {
  return market?.status === 'completed' && 'transactions' in market;
}
