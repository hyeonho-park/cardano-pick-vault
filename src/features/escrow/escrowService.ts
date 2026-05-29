import type { DepositDraft, ResolutionDraft } from '@/features/markets/types';
import { adaToLovelace, calculateWinningTicketIndex } from './domain';

export interface TransactionResult {
  txHash: string;
}

export interface CreateMarketParams {
  title: string;
  closeAtSlot: bigint;
  challengeEndsAtSlot: bigint;
  oraclePkh: string;
  sponsorPrizeAda?: number;
}

export async function createMarket(_params: CreateMarketParams): Promise<TransactionResult> {
  throw new Error('createMarket is not wired to Lucid Evolution yet.');
}

export async function depositToOutcome(deposit: DepositDraft): Promise<TransactionResult> {
  const lovelace = adaToLovelace(deposit.amountAda);

  if (lovelace <= 0n) {
    throw new Error('Deposit must be positive.');
  }

  throw new Error('depositToOutcome is not wired to Lucid Evolution yet.');
}

export async function resolveMarket(_resolution: ResolutionDraft): Promise<TransactionResult> {
  throw new Error('resolveMarket is not wired to Lucid Evolution yet.');
}

export async function claimOutcome(_marketId: string): Promise<TransactionResult> {
  throw new Error('claimOutcome is not wired to Lucid Evolution yet.');
}

export async function claimPrize(resolution: ResolutionDraft, ticketCount: number) {
  return {
    winningTicketIndex: calculateWinningTicketIndex(resolution, ticketCount),
  };
}
