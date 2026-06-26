'use client';

import { useMemo, useState } from 'react';
import { useWallet } from '@/features/wallet/context/WalletContext';
import type { MarketCreationPlan } from '../services/marketCreationService';
import type { CreateMarketDraft } from '../types';

const initialDraft: CreateMarketDraft = {
  title: '',
  description: '',
  category: 'DAO',
  outcomeLabels: ['Approved', 'Rejected', 'Needs revision'],
  closeAfterDays: 7,
  challengeWindowHours: 24,
  oracleSeedHex: 'c0ffee',
  sponsorPrizeAda: 25,
};

export function CreateMarketForm() {
  const { connectedWallet } = useWallet();
  const [draft, setDraft] = useState<CreateMarketDraft>(initialDraft);
  const [plan, setPlan] = useState<MarketCreationPlan | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const preview = useMemo(
    () => ({
      closeAt: `${draft.closeAfterDays} days after create`,
      challenge: `${draft.challengeWindowHours} hour challenge window`,
      commitment: `Commitment seed: ${draft.oracleSeedHex}`,
      prize: `${draft.sponsorPrizeAda} ADA sponsor draw`,
      outcomes: draft.outcomeLabels.filter((label) => label.trim()).join(' / '),
    }),
    [draft],
  );

  function updateDraft(nextDraft: CreateMarketDraft) {
    setDraft(nextDraft);
    setPlan(null);
    setTxHash(null);
    setError(null);
  }

  function updateOutcomeLabel(index: number, label: string) {
    updateDraft({
      ...draft,
      outcomeLabels: draft.outcomeLabels.map((currentLabel, currentIndex) =>
        currentIndex === index ? label : currentLabel,
      ),
    });
  }

  function addOutcomeLabel() {
    updateDraft({
      ...draft,
      outcomeLabels: [...draft.outcomeLabels, `Option ${draft.outcomeLabels.length + 1}`],
    });
  }

  function removeOutcomeLabel(index: number) {
    if (draft.outcomeLabels.length <= 2) {
      return;
    }

    updateDraft({
      ...draft,
      outcomeLabels: draft.outcomeLabels.filter((_, currentIndex) => currentIndex !== index),
    });
  }

  async function handlePrepare() {
    setError(null);
    setTxHash(null);

    if (!connectedWallet) {
      setPlan(null);
      setError('Preview 지갑을 먼저 연결해주세요.');
      return;
    }

    try {
      const { MarketCreationService } = await import('../services/marketCreationService');
      const nextPlan = await MarketCreationService.buildPlan({
        creatorAddress: connectedWallet.address,
        draft,
      });

      setPlan(nextPlan);
    } catch (nextError) {
      setPlan(null);
      setError(nextError instanceof Error ? nextError.message : '시장 생성 준비에 실패했습니다.');
    }
  }

  async function handleSubmit() {
    setError(null);
    setTxHash(null);

    if (!connectedWallet) {
      setError('Preview 지갑을 먼저 연결해주세요.');
      return;
    }

    setIsSubmitting(true);

    try {
      const { MarketCreationService } = await import('../services/marketCreationService');
      const activePlan = plan
        ?? await MarketCreationService.buildPlan({
          creatorAddress: connectedWallet.address,
          draft,
        });

      setPlan(activePlan);

      const result = await MarketCreationService.submit({
        walletApi: connectedWallet.api,
        creatorAddress: connectedWallet.address,
        draft,
        plan: activePlan,
      });

      setTxHash(result.txHash);

    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Preview 트랜잭션 제출에 실패했습니다.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="form-card">
      <label>
        <span>Title</span>
        <input
          value={draft.title}
          onChange={(event) => updateDraft({ ...draft, title: event.target.value })}
          placeholder="Will proposal X reach quorum?"
        />
      </label>

      <label>
        <span>Description</span>
        <textarea
          value={draft.description}
          onChange={(event) => updateDraft({ ...draft, description: event.target.value })}
          placeholder="Define the measurable outcome and resolution source."
          rows={5}
        />
      </label>

      <div className="field-group">
        <div className="field-group-header">
          <span>Outcome options</span>
          <button className="ghost-button compact-button" type="button" onClick={addOutcomeLabel}>
            Add option
          </button>
        </div>
        {draft.outcomeLabels.map((label, index) => (
          <div className="option-editor-row" key={index}>
            <input
              value={label}
              onChange={(event) => updateOutcomeLabel(index, event.target.value)}
              placeholder={`Option ${index + 1}`}
            />
            <button
              className="secondary-button compact-button"
              disabled={draft.outcomeLabels.length <= 2}
              type="button"
              onClick={() => removeOutcomeLabel(index)}
            >
              Remove
            </button>
          </div>
        ))}
      </div>

      <div className="two-column-fields">
        <label>
          <span>Category</span>
          <select
            value={draft.category}
            onChange={(event) => updateDraft({ ...draft, category: event.target.value })}
          >
            <option>DAO</option>
            <option>Open Source</option>
            <option>Governance</option>
            <option>Community</option>
          </select>
        </label>

        <label>
          <span>Sponsor prize ADA</span>
          <input
            min="0"
            step="1"
            type="number"
            value={draft.sponsorPrizeAda}
            onChange={(event) =>
              updateDraft({ ...draft, sponsorPrizeAda: Number(event.target.value) })
            }
          />
        </label>
      </div>

      <div className="two-column-fields">
        <label>
          <span>Close after days</span>
          <input
            min="1"
            type="number"
            value={draft.closeAfterDays}
            onChange={(event) =>
              updateDraft({ ...draft, closeAfterDays: Number(event.target.value) })
            }
          />
        </label>

        <label>
          <span>Challenge hours</span>
          <input
            min="1"
            type="number"
            value={draft.challengeWindowHours}
            onChange={(event) =>
              updateDraft({ ...draft, challengeWindowHours: Number(event.target.value) })
            }
          />
        </label>
      </div>

      <label>
        <span>Oracle seed hex</span>
        <input
          value={draft.oracleSeedHex}
          onChange={(event) => updateDraft({ ...draft, oracleSeedHex: event.target.value })}
          placeholder="c0ffee"
        />
      </label>

      <div className="draft-preview">
        <strong>Draft preview</strong>
        <span>{preview.outcomes}</span>
        <span>{preview.closeAt}</span>
        <span>{preview.challenge}</span>
        <span>{preview.commitment}</span>
        <span>{preview.prize}</span>
      </div>

      {plan ? (
        <div className="draft-preview prepared-output">
          <strong>Prepared contract output</strong>
          <span>Market ID: {plan.marketId}</span>
          <span>Options: {plan.outcomeOptions.map((option) => option.label).join(' / ')}</span>
          <span>Output lovelace: {plan.preparedMarket.outputLovelace.toString()}</span>
          <span>Randomness commitment: {plan.randomnessCommitmentHex}</span>
          <span>Script hash: {plan.preparedMarket.scriptHash}</span>
          <span>Script address: {plan.preparedMarket.scriptAddress}</span>
        </div>
      ) : null}

      {txHash ? (
        <div className="draft-preview prepared-output">
          <strong>Submitted</strong>
          <span>Tx hash: {txHash}</span>
          {plan ? (
            <a className="secondary-button compact-button" href={`/markets/${plan.marketId}`}>
              Open created market
            </a>
          ) : null}
        </div>
      ) : null}

      {error ? <p className="panel-error">{error}</p> : null}

      <div className="form-actions">
        <button className="secondary-button" type="button" onClick={() => void handlePrepare()}>
          Prepare transaction
        </button>
        <button
          className="primary-button"
          disabled={isSubmitting}
          type="button"
          onClick={() => void handleSubmit()}
        >
          {isSubmitting ? 'Submitting...' : 'Create on Preview'}
        </button>
      </div>
    </form>
  );
}
