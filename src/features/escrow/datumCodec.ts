import { Constr, Data } from '@lucid-evolution/lucid';

export type MarketStatus = 'Open' | 'Resolved' | 'Finalized' | 'Cancelled';

export interface MarketDatum {
  marketIdHex: string;
  creatorPkh: string;
  oraclePkh: string;
  treasuryPkh: string;
  outcomeOptionIdsHex: string[];
  optionPoolsLovelace: bigint[];
  prizePoolLovelace: bigint;
  ticketCount: bigint;
  closeAtSlot: bigint;
  challengeEndsAtSlot: bigint;
  status: MarketStatus;
  winningOptionIdHex: string | null;
  randomnessHex: string | null;
}

const MARKET_STATUS_CONSTRUCTOR: Record<MarketStatus, number> = {
  Open: 0,
  Resolved: 1,
  Finalized: 2,
  Cancelled: 3,
};

export function encodeMarketDatum(datum: MarketDatum): string {
  return Data.to(
    new Constr(0, [
      datum.marketIdHex,
      datum.creatorPkh,
      datum.oraclePkh,
      datum.treasuryPkh,
      datum.outcomeOptionIdsHex,
      datum.optionPoolsLovelace,
      datum.prizePoolLovelace,
      datum.ticketCount,
      datum.closeAtSlot,
      datum.challengeEndsAtSlot,
      new Constr(MARKET_STATUS_CONSTRUCTOR[datum.status], []),
      encodeOption(datum.winningOptionIdHex, (optionIdHex) => optionIdHex),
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

function encodeOption<T>(value: T | null, encodeSome: (value: T) => Data): Constr<Data> {
  if (value === null) {
    return new Constr(1, []);
  }

  return new Constr(0, [encodeSome(value)]);
}
