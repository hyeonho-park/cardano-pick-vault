export type OutcomeOptionId = string;

export type MarketStatus = 'open' | 'closed' | 'resolved' | 'finalized';

export interface OutcomeOption {
  id: OutcomeOptionId;
  label: string;
  poolAda: number;
}

export interface MarketSummary {
  id: string;
  title: string;
  description: string;
  category: string;
  status: MarketStatus;
  closeAt: string;
  outcomeOptions: OutcomeOption[];
  prizePoolAda: number;
  ticketCount: number;
}

export interface CreateMarketDraft {
  title: string;
  description: string;
  category: string;
  outcomeLabels: string[];
  closeAfterDays: number;
  challengeWindowHours: number;
  sponsorPrizeAda: number;
}

export interface DepositDraft {
  marketId: string;
  optionId: OutcomeOptionId;
  amountAda: number;
}

export interface ResolutionDraft {
  marketId: string;
  winningOptionId: OutcomeOptionId;
  randomnessHex: string;
}
