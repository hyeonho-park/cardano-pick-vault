import type { DepositDraft, ResolutionDraft } from '@/features/markets/types';
import {
  type PreparedDeposit,
  type PrizeDrawPreview,
  adaToLovelace,
  calculateWinningTicketIndex,
} from '@/features/escrow/domain';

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
}

export const prepareDeposit = MarketParticipationService.prepareDeposit;
export const previewPrizeDraw = MarketParticipationService.previewPrizeDraw;
