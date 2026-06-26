import type { WalletApi } from '@lucid-evolution/lucid';
import type { DepositDraft, ResolutionDraft } from '@/features/markets/types';
import {
  type PreparedDeposit,
  type PrizeDrawPreview,
  adaToLovelace,
  calculateWinningTicketIndex,
} from '@/features/escrow/domain';
import {
  type TransactionResult,
  cancelMarket,
  claimOutcome,
  claimPrize,
  depositToOutcome,
  finalizeMarket,
  refundTicket,
  refundTreasury,
  resolveMarket,
} from '@/features/escrow/escrowService';

export interface DepositSubmitCommand {
  deposit: DepositDraft;
  ownerAddress: string;
  walletApi: WalletApi;
}

export interface ResolutionSubmitCommand {
  resolution: ResolutionDraft;
  signerAddress: string;
  walletApi: WalletApi;
}

export interface MarketSignerCommand {
  marketId: string;
  signerAddress: string;
  walletApi: WalletApi;
}

export interface MarketClaimCommand {
  claimantAddress: string;
  marketId: string;
  walletApi: WalletApi;
}

export interface TreasuryRefundCommand {
  marketId: string;
  treasuryAddress: string;
  walletApi: WalletApi;
}

export class MarketParticipationService {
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
      optionId: deposit.optionId,
      ownerAddress,
      amountAda: deposit.amountAda,
      amountLovelace,
    };
  }

  static previewPrizeDraw(
    resolution: ResolutionDraft,
    ticketCount: number,
  ): PrizeDrawPreview {
    return {
      winningTicketIndex: calculateWinningTicketIndex(resolution, ticketCount),
    };
  }

  static submitDeposit(command: DepositSubmitCommand): Promise<TransactionResult> {
    return depositToOutcome({
      deposit: command.deposit,
      ownerAddress: command.ownerAddress,
      walletApi: command.walletApi,
    });
  }

  static submitResolution(command: ResolutionSubmitCommand): Promise<TransactionResult> {
    return resolveMarket({
      resolution: command.resolution,
      signerAddress: command.signerAddress,
      walletApi: command.walletApi,
    });
  }

  static submitFinalization(command: MarketSignerCommand): Promise<TransactionResult> {
    return finalizeMarket({
      marketId: command.marketId,
      signerAddress: command.signerAddress,
      walletApi: command.walletApi,
    });
  }

  static submitOutcomeClaim(command: MarketClaimCommand): Promise<TransactionResult> {
    return claimOutcome({
      claimantAddress: command.claimantAddress,
      marketId: command.marketId,
      walletApi: command.walletApi,
    });
  }

  static submitPrizeClaim(command: MarketClaimCommand): Promise<TransactionResult> {
    return claimPrize({
      claimantAddress: command.claimantAddress,
      marketId: command.marketId,
      walletApi: command.walletApi,
    });
  }

  static submitCancellation(command: MarketSignerCommand): Promise<TransactionResult> {
    return cancelMarket({
      marketId: command.marketId,
      signerAddress: command.signerAddress,
      walletApi: command.walletApi,
    });
  }

  static submitTreasuryRefund(command: TreasuryRefundCommand): Promise<TransactionResult> {
    return refundTreasury({
      marketId: command.marketId,
      treasuryAddress: command.treasuryAddress,
      walletApi: command.walletApi,
    });
  }

  static submitTicketRefund(command: MarketClaimCommand): Promise<TransactionResult> {
    return refundTicket({
      claimantAddress: command.claimantAddress,
      marketId: command.marketId,
      walletApi: command.walletApi,
    });
  }
}

export const prepareDeposit = MarketParticipationService.prepareDeposit;
export const previewPrizeDraw = MarketParticipationService.previewPrizeDraw;
export const submitDeposit = MarketParticipationService.submitDeposit;
export const submitResolution = MarketParticipationService.submitResolution;
export const submitFinalization = MarketParticipationService.submitFinalization;
export const submitOutcomeClaim = MarketParticipationService.submitOutcomeClaim;
export const submitPrizeClaim = MarketParticipationService.submitPrizeClaim;
export const submitCancellation = MarketParticipationService.submitCancellation;
export const submitTreasuryRefund = MarketParticipationService.submitTreasuryRefund;
export const submitTicketRefund = MarketParticipationService.submitTicketRefund;
