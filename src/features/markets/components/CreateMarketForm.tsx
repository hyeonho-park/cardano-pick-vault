'use client';

import { useMemo, useState } from 'react';
import type { CreateMarketDraft } from '../types';

const initialDraft: CreateMarketDraft = {
  title: '',
  description: '',
  category: 'DAO',
  closeAfterDays: 7,
  challengeWindowHours: 24,
  sponsorPrizeAda: 25,
};

export function CreateMarketForm() {
  const [draft, setDraft] = useState<CreateMarketDraft>(initialDraft);

  const preview = useMemo(
    () => ({
      closeAt: `${draft.closeAfterDays} days after create`,
      challenge: `${draft.challengeWindowHours} hour challenge window`,
      prize: `${draft.sponsorPrizeAda} ADA sponsor draw`,
    }),
    [draft],
  );

  return (
    <form className="form-card">
      <label>
        <span>Title</span>
        <input
          value={draft.title}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          placeholder="Will proposal X reach quorum?"
        />
      </label>

      <label>
        <span>Description</span>
        <textarea
          value={draft.description}
          onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          placeholder="Define the measurable outcome and resolution source."
          rows={5}
        />
      </label>

      <div className="two-column-fields">
        <label>
          <span>Category</span>
          <select
            value={draft.category}
            onChange={(event) => setDraft({ ...draft, category: event.target.value })}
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
              setDraft({ ...draft, sponsorPrizeAda: Number(event.target.value) })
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
              setDraft({ ...draft, closeAfterDays: Number(event.target.value) })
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
              setDraft({ ...draft, challengeWindowHours: Number(event.target.value) })
            }
          />
        </label>
      </div>

      <div className="draft-preview">
        <strong>Draft preview</strong>
        <span>{preview.closeAt}</span>
        <span>{preview.challenge}</span>
        <span>{preview.prize}</span>
      </div>

      <button className="primary-button" type="button">
        Prepare transaction
      </button>
    </form>
  );
}
