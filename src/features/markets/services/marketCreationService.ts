import type { WalletApi } from '@lucid-evolution/lucid';
import type { CreateMarketDraft, OutcomeOption } from '@/features/markets/types';
import {
  type PreparedMarket,
  type TransactionResult,
  createMarket,
  prepareMarket,
} from '@/features/escrow/escrowService';
import { hashRandomnessHex, normalizeHex } from '@/features/escrow/domain';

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
  outcomeOptions: OutcomeOption[];
  closeAtSlot: bigint;
  challengeEndsAtSlot: bigint;
  oracleSeedHex: string;
  randomnessCommitmentHex: string;
  preparedMarket: PreparedMarket;
}

const MS_PER_DAY = 86_400_000;
const MS_PER_HOUR = 3_600_000;

export class MarketCreationService {
  static async buildPlan(command: MarketCreationCommand): Promise<MarketCreationPlan> {
    assertDraftIsValid(command.draft);

    if (!command.creatorAddress) {
      throw new Error('시장 생성을 준비하려면 지갑 주소가 필요합니다.');
    }

    const marketId = buildMarketId(command.draft.title);
    const outcomeOptions = buildOutcomeOptions(command.draft.outcomeLabels);
    const oracleSeedHex = normalizeHex(command.draft.oracleSeedHex);
    const randomnessCommitmentHex = hashRandomnessHex(oracleSeedHex);
    const closeAtSlot = estimateFutureUnixTime(command.draft.closeAfterDays * MS_PER_DAY);
    const challengeEndsAtSlot = closeAtSlot
      + BigInt(command.draft.challengeWindowHours * MS_PER_HOUR);

    return {
      marketId,
      title: command.draft.title.trim(),
      outcomeOptions,
      closeAtSlot,
      challengeEndsAtSlot,
      oracleSeedHex,
      randomnessCommitmentHex,
      preparedMarket: await prepareMarket({
        creatorAddress: command.creatorAddress,
        marketId,
        title: command.draft.title.trim(),
        outcomeOptionIds: outcomeOptions.map((option) => option.id),
        closeAtSlot,
        challengeEndsAtSlot,
        randomnessCommitmentHex,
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
      outcomeOptionIds: command.plan.outcomeOptions.map((option) => option.id),
      closeAtSlot: command.plan.closeAtSlot,
      challengeEndsAtSlot: command.plan.challengeEndsAtSlot,
      randomnessCommitmentHex: command.plan.randomnessCommitmentHex,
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

  if (buildOutcomeOptions(draft.outcomeLabels).length < 2) {
    throw new Error('선택지는 최소 2개 이상 필요합니다.');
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

  normalizeHex(draft.oracleSeedHex);
}

function buildOutcomeOptions(labels: string[]): OutcomeOption[] {
  const seen = new Set<string>();

  return labels
    .map((label) => label.trim())
    .filter(Boolean)
    .map((label, index) => {
      const baseId = slugify(label) || `option-${index + 1}`;
      const id = seen.has(baseId) ? `${baseId}-${index + 1}` : baseId;
      seen.add(id);

      return {
        id,
        label,
        poolAda: 0,
      };
    });
}

function buildMarketId(title: string): string {
  const slug = slugify(title).slice(0, 48);

  return `${slug || 'market'}-${Date.now().toString(36)}`;
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function estimateFutureUnixTime(msFromNow: number): bigint {
  return BigInt(Date.now() + msFromNow);
}
