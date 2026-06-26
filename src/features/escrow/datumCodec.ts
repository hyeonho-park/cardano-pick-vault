import { Constr, Data } from '@lucid-evolution/lucid';

export type MarketStatus = 'Open' | 'Resolved' | 'Finalized' | 'Cancelled';

export interface TicketDatum {
  ownerPkh: string;
  optionIdHex: string;
  depositLovelace: bigint;
  outcomeClaimed: bigint;
  prizeClaimed: bigint;
}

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
  randomnessCommitmentHex: string;
  outcomeClaimedLovelace: bigint;
  prizeClaimed: bigint;
  tickets: TicketDatum[];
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
      datum.randomnessCommitmentHex,
      datum.outcomeClaimedLovelace,
      datum.prizeClaimed,
      datum.tickets.map(encodeTicketDatum),
    ]),
  );
}

export function decodeMarketDatum(datumCbor: string): MarketDatum {
  const decoded = Data.from(datumCbor);

  if (!(decoded instanceof Constr) || decoded.index !== 0 || decoded.fields.length !== 17) {
    throw new Error('Invalid market datum shape.');
  }

  const fields = decoded.fields;

  return {
    marketIdHex: expectBytes(fields[0]),
    creatorPkh: expectBytes(fields[1]),
    oraclePkh: expectBytes(fields[2]),
    treasuryPkh: expectBytes(fields[3]),
    outcomeOptionIdsHex: expectList(fields[4]).map(expectBytes),
    optionPoolsLovelace: expectList(fields[5]).map(expectBigInt),
    prizePoolLovelace: expectBigInt(fields[6]),
    ticketCount: expectBigInt(fields[7]),
    closeAtSlot: expectBigInt(fields[8]),
    challengeEndsAtSlot: expectBigInt(fields[9]),
    status: decodeMarketStatus(fields[10]),
    winningOptionIdHex: decodeOption(fields[11], expectBytes),
    randomnessHex: decodeOption(fields[12], expectBytes),
    randomnessCommitmentHex: expectBytes(fields[13]),
    outcomeClaimedLovelace: expectBigInt(fields[14]),
    prizeClaimed: expectBigInt(fields[15]),
    tickets: expectList(fields[16]).map(decodeTicketDatum),
  };
}

export function encodeAction(
  action:
    | 'Deposit'
    | 'Resolve'
    | 'Finalize'
    | 'Cancel'
    | 'RefundTicket'
    | 'RefundTreasury'
    | { type: 'ClaimOutcome'; ticketIndex: bigint | number }
    | { type: 'ClaimPrize'; ticketIndex: bigint | number }
    | { type: 'RefundTicket'; ticketIndex: bigint | number },
) {
  if (typeof action === 'object') {
    const index = {
      ClaimOutcome: 3,
      ClaimPrize: 4,
      RefundTicket: 6,
    }[action.type];

    return Data.to(new Constr(index, [BigInt(action.ticketIndex)]));
  }

  const index = {
    Deposit: 0,
    Resolve: 1,
    Finalize: 2,
    Cancel: 5,
    RefundTicket: 6,
    RefundTreasury: 7,
  }[action];

  return Data.to(new Constr(index, []));
}

function encodeTicketDatum(ticket: TicketDatum): Constr<Data> {
  return new Constr(0, [
    ticket.ownerPkh,
    ticket.optionIdHex,
    ticket.depositLovelace,
    ticket.outcomeClaimed,
    ticket.prizeClaimed,
  ]);
}

function decodeTicketDatum(value: Data): TicketDatum {
  if (!(value instanceof Constr) || value.index !== 0 || value.fields.length !== 5) {
    throw new Error('Invalid ticket datum shape.');
  }

  return {
    ownerPkh: expectBytes(value.fields[0]),
    optionIdHex: expectBytes(value.fields[1]),
    depositLovelace: expectBigInt(value.fields[2]),
    outcomeClaimed: expectBigInt(value.fields[3]),
    prizeClaimed: expectBigInt(value.fields[4]),
  };
}

function encodeOption<T>(value: T | null, encodeSome: (value: T) => Data): Constr<Data> {
  if (value === null) {
    return new Constr(1, []);
  }

  return new Constr(0, [encodeSome(value)]);
}

function decodeOption<T>(value: Data, decodeSome: (value: Data) => T): T | null {
  if (!(value instanceof Constr)) {
    throw new Error('Invalid option datum.');
  }

  if (value.index === 1) {
    return null;
  }

  if (value.index === 0 && value.fields.length === 1) {
    return decodeSome(value.fields[0]);
  }

  throw new Error('Invalid option datum constructor.');
}

function decodeMarketStatus(value: Data): MarketStatus {
  if (!(value instanceof Constr)) {
    throw new Error('Invalid market status datum.');
  }

  const statusByConstructor: Record<number, MarketStatus> = {
    0: 'Open',
    1: 'Resolved',
    2: 'Finalized',
    3: 'Cancelled',
  };
  const status = statusByConstructor[value.index];

  if (!status) {
    throw new Error(`Unknown market status constructor: ${value.index}`);
  }

  return status;
}

function expectBytes(value: Data): string {
  if (typeof value !== 'string') {
    throw new Error('Expected datum bytes.');
  }

  return value;
}

function expectBigInt(value: Data): bigint {
  if (typeof value !== 'bigint') {
    throw new Error('Expected datum integer.');
  }

  return value;
}

function expectList(value: Data): Data[] {
  if (!Array.isArray(value)) {
    throw new Error('Expected datum list.');
  }

  return value;
}
