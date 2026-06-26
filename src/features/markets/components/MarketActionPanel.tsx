'use client';

import { useEffect, useMemo, useState } from 'react';
import type { PreparedDeposit } from '@/features/escrow/domain';
import { useWallet } from '@/features/wallet/context/WalletContext';
import { MarketParticipationService } from '../services/marketParticipationService';
import type { MarketSummary, OutcomeOptionId } from '../types';

interface MarketActionPanelProps {
  market: MarketSummary;
  onMarketChanged?: () => void;
}

export function MarketActionPanel({ market, onMarketChanged }: MarketActionPanelProps) {
  const { connectedWallet } = useWallet();
  const firstOptionId = market.outcomeOptions[0]?.id ?? '';
  const [optionId, setOptionId] = useState<OutcomeOptionId>(firstOptionId);
  const [amountAda, setAmountAda] = useState(10);
  const [randomnessHex, setRandomnessHex] = useState('c0ffee');
  const [winningOptionId, setWinningOptionId] = useState<OutcomeOptionId>(firstOptionId);
  const [preparedDeposit, setPreparedDeposit] = useState<PreparedDeposit | null>(null);
  const [depositTxHash, setDepositTxHash] = useState<string | null>(null);
  const [actionTxHash, setActionTxHash] = useState<string | null>(null);
  const [isSubmittingDeposit, setIsSubmittingDeposit] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!market.outcomeOptions.some((option) => option.id === optionId)) {
      setOptionId(firstOptionId);
    }

    if (!market.outcomeOptions.some((option) => option.id === winningOptionId)) {
      setWinningOptionId(firstOptionId);
    }
  }, [firstOptionId, market.outcomeOptions, optionId, winningOptionId]);

  const winningTicketIndex = useMemo(
    () => {
      if (market.ticketCount <= 0) {
        return null;
      }

      return MarketParticipationService.previewPrizeDraw(
        {
          marketId: market.id,
          winningOptionId,
          randomnessHex,
        },
        market.ticketCount,
      );
    },
    [market.id, market.ticketCount, randomnessHex, winningOptionId],
  );

  const submitDeposit = async () => {
    if (!connectedWallet) {
      setError('먼저 지갑을 연결해주세요.');
      return;
    }

    try {
      setIsSubmittingDeposit(true);
      setDepositTxHash(null);

      const deposit = {
        amountAda,
        marketId: market.id,
        optionId,
      };
      const nextPreparedDeposit = MarketParticipationService.prepareDeposit(
        deposit,
        connectedWallet.address,
      );
      const result = await MarketParticipationService.submitDeposit({
        deposit,
        ownerAddress: connectedWallet.address,
        walletApi: connectedWallet.api,
      });

      setPreparedDeposit(nextPreparedDeposit);
      setDepositTxHash(result.txHash);
      setError(null);
      onMarketChanged?.();
      window.setTimeout(() => onMarketChanged?.(), 3_000);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Deposit 제출 실패');
    } finally {
      setIsSubmittingDeposit(false);
    }
  };

  const runMarketAction = async (
    actionLabel: string,
    submit: () => Promise<{ txHash: string }>,
  ) => {
    if (!connectedWallet) {
      setError('먼저 지갑을 연결해주세요.');
      return;
    }

    try {
      setBusyAction(actionLabel);
      setActionTxHash(null);

      const result = await submit();

      setActionTxHash(result.txHash);
      setError(null);
      onMarketChanged?.();
      window.setTimeout(() => onMarketChanged?.(), 3_000);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : `${actionLabel} 제출 실패`);
    } finally {
      setBusyAction(null);
    }
  };

  const submitResolution = () => runMarketAction('Resolve', () => {
    if (!connectedWallet) {
      throw new Error('먼저 지갑을 연결해주세요.');
    }

    return MarketParticipationService.submitResolution({
      resolution: {
        marketId: market.id,
        randomnessHex,
        winningOptionId,
      },
      signerAddress: connectedWallet.address,
      walletApi: connectedWallet.api,
    });
  });

  const submitFinalization = () => runMarketAction('Finalize', () => {
    if (!connectedWallet) {
      throw new Error('먼저 지갑을 연결해주세요.');
    }

    return MarketParticipationService.submitFinalization({
      marketId: market.id,
      signerAddress: connectedWallet.address,
      walletApi: connectedWallet.api,
    });
  });

  const submitOutcomeClaim = () => runMarketAction('Claim outcome', () => {
    if (!connectedWallet) {
      throw new Error('먼저 지갑을 연결해주세요.');
    }

    return MarketParticipationService.submitOutcomeClaim({
      claimantAddress: connectedWallet.address,
      marketId: market.id,
      walletApi: connectedWallet.api,
    });
  });

  const submitPrizeClaim = () => runMarketAction('Claim prize', () => {
    if (!connectedWallet) {
      throw new Error('먼저 지갑을 연결해주세요.');
    }

    return MarketParticipationService.submitPrizeClaim({
      claimantAddress: connectedWallet.address,
      marketId: market.id,
      walletApi: connectedWallet.api,
    });
  });

  const submitTicketRefund = () => runMarketAction('Refund ticket', () => {
    if (!connectedWallet) {
      throw new Error('먼저 지갑을 연결해주세요.');
    }

    return MarketParticipationService.submitTicketRefund({
      claimantAddress: connectedWallet.address,
      marketId: market.id,
      walletApi: connectedWallet.api,
    });
  });

  const submitCancellation = () => runMarketAction('Cancel', () => {
    if (!connectedWallet) {
      throw new Error('먼저 지갑을 연결해주세요.');
    }

    return MarketParticipationService.submitCancellation({
      marketId: market.id,
      signerAddress: connectedWallet.address,
      walletApi: connectedWallet.api,
    });
  });

  const submitTreasuryRefund = () => runMarketAction('Refund treasury', () => {
    if (!connectedWallet) {
      throw new Error('먼저 지갑을 연결해주세요.');
    }

    return MarketParticipationService.submitTreasuryRefund({
      marketId: market.id,
      treasuryAddress: connectedWallet.address,
      walletApi: connectedWallet.api,
    });
  });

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

      <button
        className="primary-button"
        disabled={isSubmittingDeposit || market.status !== 'open'}
        onClick={submitDeposit}
        type="button"
      >
        {isSubmittingDeposit ? 'Submitting...' : 'Submit deposit'}
      </button>

      {preparedDeposit ? (
        <div className="draft-preview">
          <strong>Deposit submitted</strong>
          <span>{preparedDeposit.optionId} on {preparedDeposit.marketId}</span>
          <span>{preparedDeposit.amountLovelace.toString()} lovelace</span>
          {depositTxHash ? <span>Tx hash: {depositTxHash}</span> : null}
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
        {winningTicketIndex ? (
          <span>Ticket #{winningTicketIndex.winningTicketIndex}</span>
        ) : (
          <span>Waiting for the first deposit ticket.</span>
        )}
        <span>{amountAda} ADA draft deposit</span>
      </div>

      <button
        className="secondary-button"
        disabled={busyAction !== null || market.status !== 'open'}
        onClick={submitResolution}
        type="button"
      >
        {busyAction === 'Resolve' ? 'Resolving...' : 'Resolve outcome'}
      </button>

      <button
        className="secondary-button"
        disabled={busyAction !== null || market.status !== 'resolved'}
        onClick={submitFinalization}
        type="button"
      >
        {busyAction === 'Finalize' ? 'Finalizing...' : 'Finalize market'}
      </button>

      <div className="panel-divider" />

      <div>
        <p className="eyebrow">Claim</p>
        <h2>Payouts</h2>
      </div>

      <button
        className="secondary-button"
        disabled={busyAction !== null || market.status !== 'finalized'}
        onClick={submitOutcomeClaim}
        type="button"
      >
        {busyAction === 'Claim outcome' ? 'Claiming...' : 'Claim winning pool'}
      </button>

      <button
        className="secondary-button"
        disabled={busyAction !== null || market.status !== 'finalized'}
        onClick={submitPrizeClaim}
        type="button"
      >
        {busyAction === 'Claim prize' ? 'Claiming...' : 'Claim draw prize'}
      </button>

      <button
        className="ghost-button"
        disabled={busyAction !== null || (market.status !== 'open' && market.status !== 'resolved')}
        onClick={submitCancellation}
        type="button"
      >
        {busyAction === 'Cancel' ? 'Cancelling...' : 'Cancel market'}
      </button>

      <button
        className="ghost-button"
        disabled={busyAction !== null || market.status !== 'closed'}
        onClick={submitTicketRefund}
        type="button"
      >
        {busyAction === 'Refund ticket' ? 'Refunding...' : 'Refund my deposit'}
      </button>

      <button
        className="ghost-button"
        disabled={busyAction !== null || market.status !== 'closed'}
        onClick={submitTreasuryRefund}
        type="button"
      >
        {busyAction === 'Refund treasury' ? 'Refunding...' : 'Refund treasury'}
      </button>

      {actionTxHash ? (
        <div className="draft-preview prepared-output">
          <strong>Market action submitted</strong>
          <span>Tx hash: {actionTxHash}</span>
        </div>
      ) : null}
    </aside>
  );
}
