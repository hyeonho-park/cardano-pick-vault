import { Constr, Data } from '@lucid-evolution/lucid';
import type { OutcomeSide } from '@/features/markets/types';

export type MarketStatus = 'Open' | 'Resolved' | 'Finalized' | 'Cancelled';

export interface MarketDatum {
  marketIdHex: string;
  creatorPkh: string;
  oraclePkh: string;
  treasuryPkh: string;
  yesPoolLovelace: bigint;
  noPoolLovelace: bigint;
  prizePoolLovelace: bigint;
  ticketCount: bigint;
  closeAtSlot: bigint;
  challengeEndsAtSlot: bigint;
  status: MarketStatus;
  winningOutcome: OutcomeSide | null;
  randomnessHex: string | null;
}

const MARKET_STATUS_CONSTRUCTOR: Record<MarketStatus, number> = {
  Open: 0,
  Resolved: 1,
  Finalized: 2,
  Cancelled: 3,
};

const OUTCOME_CONSTRUCTOR: Record<OutcomeSide, number> = {
  YES: 0,
  NO: 1,
};

export function encodeMarketDatum(datum: MarketDatum): string {
  return Data.to(
    new Constr(0, [
      datum.marketIdHex,
      datum.creatorPkh,
      datum.oraclePkh,
      datum.treasuryPkh,
      datum.yesPoolLovelace,
      datum.noPoolLovelace,
      datum.prizePoolLovelace,
      datum.ticketCount,
      datum.closeAtSlot,
      datum.challengeEndsAtSlot,
      new Constr(MARKET_STATUS_CONSTRUCTOR[datum.status], []),
      encodeOption(datum.winningOutcome, encodeOutcome),
      encodeOption(datum.randomnessHex, (randomnessHex) => randomnessHex),
    ]),
  );
}

export function encodeAction(
  action: 'Deposit' | 'Resolve' | 'Finalize' | 'ClaimOutcome' | 'ClaimPrize' | 'RefundTreasury',
) {
  const index = {
    Deposit: 0,
    Resolve: 1,
    Finalize: 2,
    ClaimOutcome: 3,
    ClaimPrize: 4,
    RefundTreasury: 5,
  }[action];

  return Data.to(new Constr(index, []));
}

function encodeOutcome(outcome: OutcomeSide) {
  return new Constr(OUTCOME_CONSTRUCTOR[outcome], []);
}

function encodeOption<T>(value: T | null, encodeSome: (value: T) => Data): Constr<Data> {
  if (value === null) {
    return new Constr(1, []);
  }

  return new Constr(0, [encodeSome(value)]);
}
