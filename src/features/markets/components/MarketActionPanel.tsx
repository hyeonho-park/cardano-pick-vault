'use client';

import { useMemo, useState } from 'react';
import type { PreparedDeposit } from '@/features/escrow/domain';
import { useWallet } from '@/features/wallet/context/WalletContext';
import { MarketParticipationService } from '../services/marketParticipationService';
import type { MarketSummary, OutcomeOptionId } from '../types';

interface MarketActionPanelProps {
  market: MarketSummary;
}

export function MarketActionPanel({ market }: MarketActionPanelProps) {
  const { connectedWallet } = useWallet();
  const firstOptionId = market.outcomeOptions[0]?.id ?? '';
  const [optionId, setOptionId] = useState<OutcomeOptionId>(firstOptionId);
  const [amountAda, setAmountAda] = useState(10);
  const [randomnessHex, setRandomnessHex] = useState('c0ffee');
  const [winningOptionId, setWinningOptionId] = useState<OutcomeOptionId>(firstOptionId);
  const [preparedDeposit, setPreparedDeposit] = useState<PreparedDeposit | null>(null);
  const [error, setError] = useState<string | null>(null);

  const winningTicketIndex = useMemo(
    () =>
      MarketParticipationService.previewPrizeDraw(
        {
          marketId: market.id,
          winningOptionId,
          randomnessHex,
        },
        market.ticketCount,
      ),
    [market.id, market.ticketCount, randomnessHex, winningOptionId],
  );

  const prepareDeposit = () => {
    if (!connectedWallet) {
      setError('먼저 지갑을 연결해주세요.');
      return;
    }

    try {
      setPreparedDeposit(
        MarketParticipationService.prepareDeposit(
          {
            marketId: market.id,
            optionId,
            amountAda,
          },
          connectedWallet.address,
        ),
      );
      setError(null);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Deposit draft 생성 실패');
    }
  };

  return (
    <aside className="action-panel">
      <div>
        <p className="eyebrow">Deposit</p>
        <h2>Join outcome</h2>
      </div>

      <div className="segmented-control dynamic-options" aria-label="Outcome option">
        {market.outcomeOptions.map((option) => (
          <button
            className={optionId === option.id ? 'selected' : ''}
            key={option.id}
            onClick={() => setOptionId(option.id)}
            type="button"
          >
            {option.label}
          </button>
        ))}
      </div>

      <label>
        <span>Deposit ADA</span>
        <input
          min="1"
          step="1"
          type="number"
          value={amountAda}
          onChange={(event) => setAmountAda(Number(event.target.value))}
        />
      </label>

      <button className="primary-button" onClick={prepareDeposit} type="button">
        Prepare deposit
      </button>

      {preparedDeposit ? (
        <div className="draft-preview">
          <strong>Deposit draft</strong>
          <span>{preparedDeposit.optionId} on {preparedDeposit.marketId}</span>
          <span>{preparedDeposit.amountLovelace.toString()} lovelace</span>
        </div>
      ) : null}

      {error ? <p className="panel-error">{error}</p> : null}

      <div className="panel-divider" />

      <div>
        <p className="eyebrow">Oracle preview</p>
        <h2>Resolve + draw</h2>
      </div>

      <div className="segmented-control dynamic-options" aria-label="Winning outcome">
        {market.outcomeOptions.map((option) => (
          <button
            className={winningOptionId === option.id ? 'selected' : ''}
            key={option.id}
            onClick={() => setWinningOptionId(option.id)}
            type="button"
          >
            {option.label}
          </button>
        ))}
      </div>

      <label>
        <span>Randomness seed hex</span>
        <input
          value={randomnessHex}
          onChange={(event) => setRandomnessHex(event.target.value)}
          placeholder="c0ffee"
        />
      </label>

      <div className="draft-preview">
        <strong>Prize winner preview</strong>
        <span>Ticket #{winningTicketIndex.winningTicketIndex}</span>
        <span>{amountAda} ADA draft deposit</span>
      </div>
    </aside>
  );
}
