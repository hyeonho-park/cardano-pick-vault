export type OutcomeSide = 'YES' | 'NO';

export type MarketStatus = 'open' | 'closed' | 'resolved' | 'finalized';

export interface MarketSummary {
  id: string;
  title: string;
  description: string;
  category: string;
  status: MarketStatus;
  closeAt: string;
  yesPoolAda: number;
  noPoolAda: number;
  prizePoolAda: number;
  ticketCount: number;
}

export interface CreateMarketDraft {
  title: string;
  description: string;
  category: string;
  closeAfterDays: number;
  challengeWindowHours: number;
  sponsorPrizeAda: number;
}

export interface DepositDraft {
  marketId: string;
  side: OutcomeSide;
  amountAda: number;
}

export interface ResolutionDraft {
  marketId: string;
  winningOutcome: OutcomeSide;
  randomnessHex: string;
}
