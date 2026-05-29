import type { MarketSummary } from './types';

export const sampleMarkets: MarketSummary[] = [
  {
    id: 'oss-merge-001',
    title: 'Open-source issue #42 merged within 7 days?',
    description:
      'Community reviewers forecast whether the milestone PR lands before the deadline. Sponsor prize rewards one valid participant.',
    category: 'Open Source',
    status: 'open',
    closeAt: 'Preview slot + 604800',
    outcomeOptions: [
      { id: 'merged', label: 'Merged', poolAda: 420 },
      { id: 'not-merged', label: 'Not merged', poolAda: 265 },
      { id: 'needs-extension', label: 'Needs extension', poolAda: 95 },
    ],
    prizePoolAda: 50,
    ticketCount: 137,
  },
  {
    id: 'dao-grant-001',
    title: 'DAO grant milestone accepted by the review committee?',
    description:
      'A conditional grant escrow that resolves after the committee posts an oracle-signed outcome.',
    category: 'DAO',
    status: 'closed',
    closeAt: 'Awaiting oracle',
    outcomeOptions: [
      { id: 'accepted', label: 'Accepted', poolAda: 810 },
      { id: 'rejected', label: 'Rejected', poolAda: 330 },
      { id: 'revision-requested', label: 'Revision requested', poolAda: 210 },
    ],
    prizePoolAda: 100,
    ticketCount: 221,
  },
  {
    id: 'community-vote-001',
    title: 'Will the proposal reach quorum before the close slot?',
    description:
      'A participation-focused market for governance campaigns where the prize is funded by the campaign sponsor.',
    category: 'Governance',
    status: 'resolved',
    closeAt: 'Challenge window active',
    outcomeOptions: [
      { id: 'quorum-reached', label: 'Quorum reached', poolAda: 520 },
      { id: 'quorum-missed', label: 'Quorum missed', poolAda: 490 },
      { id: 'vote-delayed', label: 'Vote delayed', poolAda: 155 },
    ],
    prizePoolAda: 75,
    ticketCount: 184,
  },
];
