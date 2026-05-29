'use client';

import { useMemo, useState } from 'react';
import type { PreparedDeposit } from '@/features/escrow/domain';
import { useWallet } from '@/features/wallet/context/WalletContext';
import { MarketParticipationService } from '../services/marketParticipationService';
import type { MarketSummary, OutcomeSide } from '../types';

interface MarketActionPanelProps {
  market: MarketSummary;
}

export function MarketActionPanel({ market }: MarketActionPanelProps) {
  const { connectedWallet } = useWallet();
  const [side, setSide] = useState<OutcomeSide>('YES');
  const [amountAda, setAmountAda] = useState(10);
  const [randomnessHex, setRandomnessHex] = useState('c0ffee');
  const [winningOutcome, setWinningOutcome] = useState<OutcomeSide>('YES');
  const [preparedDeposit, setPreparedDeposit] = useState<PreparedDeposit | null>(null);
  const [error, setError] = useState<string | null>(null);

  const winningTicketIndex = useMemo(
    () =>
      MarketParticipationService.previewPrizeDraw(
        {
          marketId: market.id,
          winningOutcome,
          randomnessHex,
        },
        market.ticketCount,
      ),
    [market.id, market.ticketCount, randomnessHex, winningOutcome],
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
            side,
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

      <div className="segmented-control" aria-label="Outcome side">
        <button
          className={side === 'YES' ? 'selected' : ''}
          onClick={() => setSide('YES')}
          type="button"
        >
          YES
        </button>
        <button
          className={side === 'NO' ? 'selected' : ''}
          onClick={() => setSide('NO')}
          type="button"
        >
          NO
        </button>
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
        Prepare {side} deposit
      </button>

      {preparedDeposit ? (
        <div className="draft-preview">
          <strong>Deposit draft</strong>
          <span>{preparedDeposit.side} on {preparedDeposit.marketId}</span>
          <span>{preparedDeposit.amountLovelace.toString()} lovelace</span>
        </div>
      ) : null}

      {error ? <p className="panel-error">{error}</p> : null}

      <div className="panel-divider" />

      <div>
        <p className="eyebrow">Oracle preview</p>
        <h2>Resolve + draw</h2>
      </div>

      <div className="segmented-control" aria-label="Winning outcome">
        <button
          className={winningOutcome === 'YES' ? 'selected' : ''}
          onClick={() => setWinningOutcome('YES')}
          type="button"
        >
          YES wins
        </button>
        <button
          className={winningOutcome === 'NO' ? 'selected' : ''}
          onClick={() => setWinningOutcome('NO')}
          type="button"
        >
          NO wins
        </button>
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
