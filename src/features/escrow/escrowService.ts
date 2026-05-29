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

export interface PreparedDeposit {
  marketId: string;
  side: DepositDraft['side'];
  ownerAddress: string;
  amountAda: number;
  amountLovelace: bigint;
}

export interface PrizeDrawPreview {
  winningTicketIndex: number;
}

export class EscrowService {
  static async createMarket(_params: CreateMarketParams): Promise<TransactionResult> {
    throw new Error('createMarket is not wired to Lucid Evolution yet.');
  }

  static prepareDeposit(deposit: DepositDraft, ownerAddress: string): PreparedDeposit {
    const amountLovelace = adaToLovelace(deposit.amountAda);

    if (!ownerAddress) {
      throw new Error('지갑 주소가 필요합니다.');
    }

    if (amountLovelace <= 0n) {
      throw new Error('Deposit must be positive.');
    }

    return {
      marketId: deposit.marketId,
      side: deposit.side,
      ownerAddress,
      amountAda: deposit.amountAda,
      amountLovelace,
    };
  }

  static async depositToOutcome(deposit: DepositDraft): Promise<TransactionResult> {
    const lovelace = adaToLovelace(deposit.amountAda);

    if (lovelace <= 0n) {
      throw new Error('Deposit must be positive.');
    }

    throw new Error('depositToOutcome is not wired to Lucid Evolution yet.');
  }

  static async resolveMarket(_resolution: ResolutionDraft): Promise<TransactionResult> {
    throw new Error('resolveMarket is not wired to Lucid Evolution yet.');
  }

  static async claimOutcome(_marketId: string): Promise<TransactionResult> {
    throw new Error('claimOutcome is not wired to Lucid Evolution yet.');
  }

  static previewPrizeDraw(
    resolution: ResolutionDraft,
    ticketCount: number,
  ): PrizeDrawPreview {
    return {
      winningTicketIndex: calculateWinningTicketIndex(resolution, ticketCount),
    };
  }
}

export const createMarket = EscrowService.createMarket;
export const depositToOutcome = EscrowService.depositToOutcome;
export const resolveMarket = EscrowService.resolveMarket;
export const claimOutcome = EscrowService.claimOutcome;
export const previewPrizeDraw = EscrowService.previewPrizeDraw;
