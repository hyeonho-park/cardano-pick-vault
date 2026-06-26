export type OutcomeOptionId = string;

export type MarketStatus = 'open' | 'closed' | 'resolved' | 'finalized' | 'completed';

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
  winningOptionId?: OutcomeOptionId;
  randomnessHex?: string;
}

export interface MarketTransactionReceipt {
  label: string;
  txHash: string;
  participant?: string;
  amountAda?: number;
}

export interface CompletedMarketReceipt extends MarketSummary {
  status: 'completed';
  scriptAddress: string;
  settlement: 'paid-out' | 'refunded';
  chainState: string;
  verifiedAt: string;
  transactions: MarketTransactionReceipt[];
}

export type MarketHistorySource = 'verified-preview-seed' | 'indexer-db';

export interface MarketHistorySnapshot {
  receipts: CompletedMarketReceipt[];
  source: MarketHistorySource;
}

export interface CreateMarketDraft {
  title: string;
  description: string;
  category: string;
  outcomeLabels: string[];
  closeAfterDays: number;
  challengeWindowHours: number;
  oracleSeedHex: string;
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
