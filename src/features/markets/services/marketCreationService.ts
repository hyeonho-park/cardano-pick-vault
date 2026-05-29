import type { WalletApi } from '@lucid-evolution/lucid';
import type { CreateMarketDraft } from '@/features/markets/types';
import {
  type PreparedMarket,
  type TransactionResult,
  createMarket,
  prepareMarket,
} from '@/features/escrow/escrowService';

export interface MarketCreationCommand {
  walletApi?: WalletApi;
  creatorAddress: string;
  draft: CreateMarketDraft;
}

export interface MarketCreationSubmitCommand extends MarketCreationCommand {
  walletApi: WalletApi;
  plan: MarketCreationPlan;
}

export interface MarketCreationPlan {
  marketId: string;
  title: string;
  closeAtSlot: bigint;
  challengeEndsAtSlot: bigint;
  preparedMarket: PreparedMarket;
}

const SECONDS_PER_DAY = 86_400;
const SECONDS_PER_HOUR = 3_600;

export class MarketCreationService {
  static async buildPlan(command: MarketCreationCommand): Promise<MarketCreationPlan> {
    assertDraftIsValid(command.draft);

    if (!command.creatorAddress) {
      throw new Error('시장 생성을 준비하려면 지갑 주소가 필요합니다.');
    }

    const marketId = buildMarketId(command.draft.title);
    const closeAtSlot = estimateFutureSlot(command.draft.closeAfterDays * SECONDS_PER_DAY);
    const challengeEndsAtSlot = closeAtSlot
      + BigInt(command.draft.challengeWindowHours * SECONDS_PER_HOUR);

    return {
      marketId,
      title: command.draft.title.trim(),
      closeAtSlot,
      challengeEndsAtSlot,
      preparedMarket: await prepareMarket({
        creatorAddress: command.creatorAddress,
        marketId,
        title: command.draft.title.trim(),
        closeAtSlot,
        challengeEndsAtSlot,
        sponsorPrizeAda: command.draft.sponsorPrizeAda,
      }),
    };
  }

  static async submit(command: MarketCreationSubmitCommand): Promise<TransactionResult> {
    return createMarket({
      walletApi: command.walletApi,
      creatorAddress: command.creatorAddress,
      marketId: command.plan.marketId,
      title: command.plan.title,
      closeAtSlot: command.plan.closeAtSlot,
      challengeEndsAtSlot: command.plan.challengeEndsAtSlot,
      sponsorPrizeAda: command.draft.sponsorPrizeAda,
    });
  }
}

export const buildMarketCreationPlan = MarketCreationService.buildPlan;
export const submitMarketCreation = MarketCreationService.submit;

function assertDraftIsValid(draft: CreateMarketDraft): void {
  if (!draft.title.trim()) {
    throw new Error('시장 제목을 입력해주세요.');
  }

  if (!draft.description.trim()) {
    throw new Error('판정 기준 설명을 입력해주세요.');
  }

  if (!Number.isFinite(draft.sponsorPrizeAda) || draft.sponsorPrizeAda < 0) {
    throw new Error('스폰서 보상 ADA는 0 이상이어야 합니다.');
  }

  if (!Number.isInteger(draft.closeAfterDays) || draft.closeAfterDays < 1) {
    throw new Error('마감일은 최소 1일 이후여야 합니다.');
  }

  if (!Number.isInteger(draft.challengeWindowHours) || draft.challengeWindowHours < 1) {
    throw new Error('챌린지 윈도우는 최소 1시간이어야 합니다.');
  }
}

function buildMarketId(title: string): string {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  return `${slug || 'market'}-${Date.now().toString(36)}`;
}

function estimateFutureSlot(secondsFromNow: number): bigint {
  return BigInt(Math.floor(Date.now() / 1000) + secondsFromNow);
}
