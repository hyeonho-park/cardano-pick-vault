import type { DepositDraft, OutcomeOptionId, ResolutionDraft } from '@/features/markets/types';

export const LOVELACE_PER_ADA = 1_000_000n;

export interface MarketDatumDraft {
  marketIdHex: string;
  creatorPkh: string;
  oraclePkh: string;
  treasuryPkh: string;
  closeAtSlot: bigint;
  challengeEndsAtSlot: bigint;
}

export interface TicketDatumDraft {
  marketIdHex: string;
  ownerPkh: string;
  optionId: OutcomeOptionId;
  ticketIndex: bigint;
  depositLovelace: bigint;
}

export interface PreparedDeposit {
  marketId: string;
  optionId: DepositDraft['optionId'];
  ownerAddress: string;
  amountAda: number;
  amountLovelace: bigint;
}

export interface PrizeDrawPreview {
  winningTicketIndex: number;
}

export function adaToLovelace(ada: number): bigint {
  if (!Number.isFinite(ada) || ada <= 0) {
    throw new Error('ADA amount must be a positive finite number.');
  }

  return BigInt(Math.floor(ada * Number(LOVELACE_PER_ADA)));
}

export function buildTicketDraft(input: {
  deposit: DepositDraft;
  ownerPkh: string;
  ticketIndex: bigint;
}): TicketDatumDraft {
  return {
    marketIdHex: utf8ToHex(input.deposit.marketId),
    ownerPkh: input.ownerPkh,
    optionId: input.deposit.optionId,
    ticketIndex: input.ticketIndex,
    depositLovelace: adaToLovelace(input.deposit.amountAda),
  };
}

export function calculateWinningTicketIndex(
  resolution: ResolutionDraft,
  ticketCount: number,
): number {
  if (ticketCount <= 0) {
    throw new Error('Ticket count must be greater than zero.');
  }

  const seed = `${resolution.marketId}:${resolution.winningOptionId}:${resolution.randomnessHex}`;
  let hash = 0;

  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }

  return hash % ticketCount;
}

export function utf8ToHex(value: string): string {
  return Array.from(new TextEncoder().encode(value))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}
