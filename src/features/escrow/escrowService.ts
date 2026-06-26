import type { Assets, UTxO, WalletApi } from '@lucid-evolution/lucid';
import { blake2b } from '@noble/hashes/blake2b';
import { getCardanoNetworkConfig } from '@/shared/config/cardano';
import type { DepositDraft, ResolutionDraft } from '@/features/markets/types';
import { getPaymentKeyHash } from '@/features/wallet/utils/address';
import { getMarketScriptAddress, getMarketScriptHash, getMarketValidator } from './contractArtifact';
import { decodeMarketDatum, encodeAction, encodeMarketDatum, type MarketDatum } from './datumCodec';
import { adaToLovelace, hashRandomnessHex, normalizeHex, utf8ToHex } from './domain';
import { createLucid } from './lucidClient';
import { RemoteCardanoProvider } from './remoteCardanoProvider';

export interface TransactionResult {
  txHash: string;
}

export interface CreateMarketParams {
  walletApi: WalletApi;
  creatorAddress: string;
  marketId: string;
  title: string;
  outcomeOptionIds: string[];
  closeAtSlot: bigint;
  challengeEndsAtSlot: bigint;
  randomnessCommitmentHex: string;
  oraclePkh?: string;
  treasuryPkh?: string;
  sponsorPrizeAda?: number;
}

export interface DepositToOutcomeParams {
  walletApi: WalletApi;
  ownerAddress: string;
  deposit: DepositDraft;
}

export interface ResolveMarketParams {
  walletApi: WalletApi;
  signerAddress: string;
  resolution: ResolutionDraft;
}

export interface FinalizeMarketParams {
  walletApi: WalletApi;
  signerAddress: string;
  marketId: string;
}

export interface ClaimMarketPayoutParams {
  walletApi: WalletApi;
  claimantAddress: string;
  marketId: string;
}

export interface CancelMarketParams {
  walletApi: WalletApi;
  signerAddress: string;
  marketId: string;
}

export interface RefundTreasuryParams {
  walletApi: WalletApi;
  treasuryAddress: string;
  marketId: string;
}

export interface RefundTicketParams {
  walletApi: WalletApi;
  claimantAddress: string;
  marketId: string;
}

export interface PreparedMarket {
  marketId: string;
  scriptAddress: string;
  scriptHash: string;
  datumCbor: string;
  prizeLovelace: bigint;
  outputLovelace: bigint;
}

const MIN_MARKET_OUTPUT_LOVELACE = 2_000_000n;

export class EscrowService {
  static async prepareMarket(params: Omit<CreateMarketParams, 'walletApi'>): Promise<PreparedMarket> {
    const networkConfig = getCardanoNetworkConfig();
    const creatorPkh = await getPaymentKeyHash(params.creatorAddress);
    const prizeLovelace = params.sponsorPrizeAda ? adaToLovelace(params.sponsorPrizeAda) : 0n;
    const outputLovelace = prizeLovelace > MIN_MARKET_OUTPUT_LOVELACE
      ? prizeLovelace
      : MIN_MARKET_OUTPUT_LOVELACE;

    const datumCbor = encodeMarketDatum({
      marketIdHex: utf8ToHex(params.marketId),
      creatorPkh,
      oraclePkh: params.oraclePkh || creatorPkh,
      treasuryPkh: params.treasuryPkh || creatorPkh,
      outcomeOptionIdsHex: params.outcomeOptionIds.map(utf8ToHex),
      optionPoolsLovelace: params.outcomeOptionIds.map(() => 0n),
      prizePoolLovelace: prizeLovelace,
      ticketCount: 0n,
      closeAtSlot: params.closeAtSlot,
      challengeEndsAtSlot: params.challengeEndsAtSlot,
      status: 'Open',
      winningOptionIdHex: null,
      randomnessHex: null,
      randomnessCommitmentHex: params.randomnessCommitmentHex,
      outcomeClaimedLovelace: 0n,
      prizeClaimed: 0n,
      tickets: [],
    });

    return {
      marketId: params.marketId,
      scriptAddress: getMarketScriptAddress(networkConfig.network),
      scriptHash: getMarketScriptHash(),
      datumCbor,
      prizeLovelace,
      outputLovelace,
    };
  }

  static async createMarket(params: CreateMarketParams): Promise<TransactionResult> {
    const preparedMarket = await EscrowService.prepareMarket(params);
    const lucid = await createLucid(params.walletApi);
    const tx = await lucid
      .newTx()
      .pay.ToContract(
        preparedMarket.scriptAddress,
        {
          kind: 'inline',
          value: preparedMarket.datumCbor,
        },
        {
          lovelace: preparedMarket.outputLovelace,
        },
      )
      .attachMetadata(674, {
        app: 'outcome-draw-escrow',
        action: 'create-market',
        marketId: params.marketId,
        title: params.title,
      })
      .complete();

    const signedTx = await tx.sign.withWallet().complete();
    const txHash = await signedTx.submit();

    return { txHash };
  }

  static async depositToOutcome(params: DepositToOutcomeParams): Promise<TransactionResult> {
    const lovelace = adaToLovelace(params.deposit.amountAda);

    if (lovelace <= 0n) {
      throw new Error('Deposit must be positive.');
    }

    const lucid = await createLucid(params.walletApi);
    const { network } = getCardanoNetworkConfig();
    const scriptAddress = getMarketScriptAddress(network);
    const provider = new RemoteCardanoProvider();
    const { datum, utxo } = await findOpenMarketUtxo({
      marketId: params.deposit.marketId,
      provider,
      scriptAddress,
    });
    const optionIndex = datum.outcomeOptionIdsHex.findIndex(
      (optionIdHex) => optionIdHex === utf8ToHex(params.deposit.optionId),
    );
    const optionIdHex = utf8ToHex(params.deposit.optionId);
    const ownerPkh = await getPaymentKeyHash(params.ownerAddress);

    if (optionIndex < 0) {
      throw new Error(`Unknown outcome option: ${params.deposit.optionId}`);
    }

    assertBefore(datum.closeAtSlot, 'Deposit window is closed.');

    const nextPools = [...datum.optionPoolsLovelace];
    nextPools[optionIndex] = (nextPools[optionIndex] ?? 0n) + lovelace;
    const nextDatum = encodeMarketDatum({
      ...datum,
      optionPoolsLovelace: nextPools,
      ticketCount: datum.ticketCount + 1n,
      tickets: [
        ...datum.tickets,
        {
          depositLovelace: lovelace,
          optionIdHex,
          outcomeClaimed: 0n,
          ownerPkh,
          prizeClaimed: 0n,
        },
      ],
    });
    const nextAssets = addLovelace(utxo.assets, lovelace);

    const tx = await lucid
      .newTx()
      .collectFrom([utxo], encodeAction('Deposit'))
      .attach.SpendingValidator(getMarketValidator())
      .pay.ToContract(
        scriptAddress,
        {
          kind: 'inline',
          value: nextDatum,
        },
        nextAssets,
      )
      .addSigner(params.ownerAddress)
      .validTo(toUnixTime(beforeBoundary(datum.closeAtSlot)))
      .attachMetadata(674, {
        action: 'deposit',
        amountLovelace: lovelace.toString(),
        app: 'outcome-draw-escrow',
        marketId: params.deposit.marketId,
        optionId: params.deposit.optionId,
      })
      .complete();

    const signedTx = await tx.sign.withWallet().complete();
    const txHash = await signedTx.submit();

    return { txHash };
  }

  static async resolveMarket(params: ResolveMarketParams): Promise<TransactionResult> {
    const randomnessHex = normalizeHex(params.resolution.randomnessHex);

    const lucid = await createLucid(params.walletApi);
    const { network } = getCardanoNetworkConfig();
    const scriptAddress = getMarketScriptAddress(network);
    const provider = new RemoteCardanoProvider();
    const { datum, utxo } = await findMarketUtxo({
      allowedStatuses: ['Open'],
      marketId: params.resolution.marketId,
      provider,
      scriptAddress,
    });
    const winningOptionIdHex = utf8ToHex(params.resolution.winningOptionId);

    if (!datum.outcomeOptionIdsHex.includes(winningOptionIdHex)) {
      throw new Error(`Unknown winning outcome option: ${params.resolution.winningOptionId}`);
    }

    if (hashRandomnessHex(randomnessHex) !== datum.randomnessCommitmentHex) {
      throw new Error('Randomness seed does not match the market commitment.');
    }

    assertAtOrAfter(datum.closeAtSlot, 'Market is not closed yet.');
    assertBefore(datum.challengeEndsAtSlot, 'Resolution challenge window has ended.');

    const nextDatum = encodeMarketDatum({
      ...datum,
      status: 'Resolved',
      winningOptionIdHex,
      randomnessHex,
    });
    const tx = await lucid
      .newTx()
      .collectFrom([utxo], encodeAction('Resolve'))
      .attach.SpendingValidator(getMarketValidator())
      .pay.ToContract(scriptAddress, { kind: 'inline', value: nextDatum }, utxo.assets)
      .addSigner(params.signerAddress)
      .validFrom(toUnixTime(afterBoundary(datum.closeAtSlot)))
      .validTo(toUnixTime(beforeBoundary(datum.challengeEndsAtSlot)))
      .attachMetadata(674, {
        action: 'resolve-market',
        app: 'outcome-draw-escrow',
        marketId: params.resolution.marketId,
        randomnessHex,
        winningOptionId: params.resolution.winningOptionId,
      })
      .complete();

    const signedTx = await tx.sign.withWallet().complete();
    const txHash = await signedTx.submit();

    return { txHash };
  }

  static async finalizeMarket(params: FinalizeMarketParams): Promise<TransactionResult> {
    const lucid = await createLucid(params.walletApi);
    const { network } = getCardanoNetworkConfig();
    const scriptAddress = getMarketScriptAddress(network);
    const provider = new RemoteCardanoProvider();
    const { datum, utxo } = await findMarketUtxo({
      allowedStatuses: ['Resolved'],
      marketId: params.marketId,
      provider,
      scriptAddress,
    });
    const nextDatum = encodeMarketDatum({
      ...datum,
      status: 'Finalized',
    });
    assertAtOrAfter(datum.challengeEndsAtSlot, 'Challenge window has not ended yet.');
    const tx = await lucid
      .newTx()
      .collectFrom([utxo], encodeAction('Finalize'))
      .attach.SpendingValidator(getMarketValidator())
      .pay.ToContract(scriptAddress, { kind: 'inline', value: nextDatum }, utxo.assets)
      .addSigner(params.signerAddress)
      .validFrom(toUnixTime(afterBoundary(datum.challengeEndsAtSlot)))
      .attachMetadata(674, {
        action: 'finalize-market',
        app: 'outcome-draw-escrow',
        marketId: params.marketId,
      })
      .complete();

    const signedTx = await tx.sign.withWallet().complete();
    const txHash = await signedTx.submit();

    return { txHash };
  }

  static async claimOutcome(params: ClaimMarketPayoutParams): Promise<TransactionResult> {
    const { datum, provider, scriptAddress, utxo } = await loadMarketForPayout(params.marketId);

    if (!datum.winningOptionIdHex) {
      throw new Error('Market has no winning outcome.');
    }

    const claimantPkh = await getPaymentKeyHash(params.claimantAddress);
    const ticketIndex = datum.tickets.findIndex(
      (ticket) =>
        ticket.ownerPkh === claimantPkh
        && ticket.optionIdHex === datum.winningOptionIdHex
        && ticket.outcomeClaimed === 0n,
    );

    if (ticketIndex < 0) {
      throw new Error('No unclaimed winning ticket found for this wallet.');
    }

    const ticket = datum.tickets[ticketIndex];
    const payoutLovelace = calculateOutcomePayout(datum, ticketIndex);

    if (payoutLovelace <= 0n) {
      throw new Error('Winning outcome payout is zero.');
    }

    const nextTickets = [...datum.tickets];
    nextTickets[ticketIndex] = {
      ...ticket,
      outcomeClaimed: 1n,
    };

    return submitPayout({
      action: { type: 'ClaimOutcome', ticketIndex },
      claimantAddress: params.claimantAddress,
      datum: {
        ...datum,
        outcomeClaimedLovelace: datum.outcomeClaimedLovelace + payoutLovelace,
        tickets: nextTickets,
      },
      metadata: {
        action: 'claim-outcome',
        app: 'outcome-draw-escrow',
        marketId: params.marketId,
        payoutLovelace: payoutLovelace.toString(),
      },
      payoutLovelace,
      provider,
      scriptAddress,
      utxo,
      walletApi: params.walletApi,
    });
  }

  static async claimPrize(params: ClaimMarketPayoutParams): Promise<TransactionResult> {
    const { datum, provider, scriptAddress, utxo } = await loadMarketForPayout(params.marketId);
    const payoutLovelace = datum.prizePoolLovelace;

    if (datum.prizeClaimed === 1n || payoutLovelace <= 0n) {
      throw new Error('Sponsor prize has already been claimed.');
    }

    const ticketIndex = getPrizeWinnerTicketIndex(datum);
    const ticket = datum.tickets[ticketIndex];
    const claimantPkh = await getPaymentKeyHash(params.claimantAddress);

    if (!ticket || ticket.ownerPkh !== claimantPkh) {
      throw new Error('This wallet does not own the winning prize ticket.');
    }

    const nextTickets = [...datum.tickets];
    nextTickets[ticketIndex] = {
      ...ticket,
      prizeClaimed: 1n,
    };

    return submitPayout({
      action: { type: 'ClaimPrize', ticketIndex },
      claimantAddress: params.claimantAddress,
      datum: {
        ...datum,
        prizeClaimed: 1n,
        tickets: nextTickets,
      },
      metadata: {
        action: 'claim-prize',
        app: 'outcome-draw-escrow',
        marketId: params.marketId,
        payoutLovelace: payoutLovelace.toString(),
      },
      payoutLovelace,
      provider,
      scriptAddress,
      utxo,
      walletApi: params.walletApi,
    });
  }

  static async cancelMarket(params: CancelMarketParams): Promise<TransactionResult> {
    const lucid = await createLucid(params.walletApi);
    const { network } = getCardanoNetworkConfig();
    const scriptAddress = getMarketScriptAddress(network);
    const provider = new RemoteCardanoProvider();
    const { datum, utxo } = await findMarketUtxo({
      allowedStatuses: ['Open', 'Resolved'],
      marketId: params.marketId,
      provider,
      scriptAddress,
    });
    const nextDatum = encodeMarketDatum({
      ...datum,
      status: 'Cancelled',
    });
    assertAtOrAfter(datum.closeAtSlot, 'Market can be cancelled only after close.');
    const tx = await lucid
      .newTx()
      .collectFrom([utxo], encodeAction('Cancel'))
      .attach.SpendingValidator(getMarketValidator())
      .pay.ToContract(scriptAddress, { kind: 'inline', value: nextDatum }, utxo.assets)
      .addSigner(params.signerAddress)
      .validFrom(toUnixTime(afterBoundary(datum.closeAtSlot)))
      .attachMetadata(674, {
        action: 'cancel-market',
        app: 'outcome-draw-escrow',
        marketId: params.marketId,
      })
      .complete();

    const signedTx = await tx.sign.withWallet().complete();
    const txHash = await signedTx.submit();

    return { txHash };
  }

  static async refundTreasury(params: RefundTreasuryParams): Promise<TransactionResult> {
    const { datum, provider, scriptAddress, utxo } = await loadCancelledMarket(params.marketId);

    if (!allTicketRefundsClaimed(datum)) {
      throw new Error('Treasury can refund sponsor prize only after all ticket deposits are refunded.');
    }

    if (datum.prizeClaimed === 1n || datum.prizePoolLovelace <= 0n) {
      throw new Error('Sponsor prize has already been refunded or is empty.');
    }

    return submitPayout({
      action: 'RefundTreasury',
      claimantAddress: params.treasuryAddress,
      datum: {
        ...datum,
        prizeClaimed: 1n,
      },
      metadata: {
        action: 'refund-treasury',
        app: 'outcome-draw-escrow',
        marketId: params.marketId,
        payoutLovelace: datum.prizePoolLovelace.toString(),
      },
      payoutLovelace: datum.prizePoolLovelace,
      provider,
      scriptAddress,
      utxo,
      walletApi: params.walletApi,
    });
  }

  static async refundTicket(params: RefundTicketParams): Promise<TransactionResult> {
    const { datum, provider, scriptAddress, utxo } = await loadCancelledMarket(params.marketId);
    const claimantPkh = await getPaymentKeyHash(params.claimantAddress);
    const ticketIndex = datum.tickets.findIndex(
      (ticket) => ticket.ownerPkh === claimantPkh && ticket.outcomeClaimed === 0n,
    );

    if (ticketIndex < 0) {
      throw new Error('No refundable cancelled ticket found for this wallet.');
    }

    const ticket = datum.tickets[ticketIndex];
    const nextTickets = [...datum.tickets];
    nextTickets[ticketIndex] = {
      ...ticket,
      outcomeClaimed: 1n,
    };

    return submitPayout({
      action: { type: 'RefundTicket', ticketIndex },
      claimantAddress: params.claimantAddress,
      datum: {
        ...datum,
        outcomeClaimedLovelace: datum.outcomeClaimedLovelace + ticket.depositLovelace,
        tickets: nextTickets,
      },
      metadata: {
        action: 'refund-ticket',
        app: 'outcome-draw-escrow',
        marketId: params.marketId,
        payoutLovelace: ticket.depositLovelace.toString(),
        ticketIndex: String(ticketIndex),
      },
      payoutLovelace: ticket.depositLovelace,
      provider,
      scriptAddress,
      utxo,
      walletApi: params.walletApi,
    });
  }
}

export const createMarket = EscrowService.createMarket;
export const prepareMarket = EscrowService.prepareMarket;
export const depositToOutcome = EscrowService.depositToOutcome;
export const resolveMarket = EscrowService.resolveMarket;
export const finalizeMarket = EscrowService.finalizeMarket;
export const claimOutcome = EscrowService.claimOutcome;
export const claimPrize = EscrowService.claimPrize;
export const cancelMarket = EscrowService.cancelMarket;
export const refundTreasury = EscrowService.refundTreasury;
export const refundTicket = EscrowService.refundTicket;

async function findOpenMarketUtxo(params: {
  marketId: string;
  provider: RemoteCardanoProvider;
  scriptAddress: string;
}): Promise<{ datum: MarketDatum; utxo: UTxO }> {
  return findMarketUtxo({ ...params, allowedStatuses: ['Open'] });
}

async function findMarketUtxo(params: {
  allowedStatuses: MarketDatum['status'][];
  marketId: string;
  provider: RemoteCardanoProvider;
  scriptAddress: string;
}): Promise<{ datum: MarketDatum; utxo: UTxO }> {
  const marketIdHex = utf8ToHex(params.marketId);
  const utxos = await params.provider.getUtxos(params.scriptAddress);

  for (const utxo of utxos) {
    const datumCbor = await resolveUtxoDatum(utxo, params.provider);

    if (!datumCbor) {
      continue;
    }

    const datum = decodeMarketDatum(datumCbor);

    if (datum.marketIdHex !== marketIdHex) {
      continue;
    }

    if (!params.allowedStatuses.includes(datum.status)) {
      throw new Error(`Market is not in an allowed state: ${datum.status}`);
    }

    return { datum, utxo };
  }

  throw new Error(`No Preview script UTxO found for market: ${params.marketId}`);
}

async function loadMarketForPayout(marketId: string): Promise<{
  datum: MarketDatum;
  provider: RemoteCardanoProvider;
  scriptAddress: string;
  utxo: UTxO;
}> {
  const { network } = getCardanoNetworkConfig();
  const scriptAddress = getMarketScriptAddress(network);
  const provider = new RemoteCardanoProvider();
  const { datum, utxo } = await findMarketUtxo({
    allowedStatuses: ['Finalized'],
    marketId,
    provider,
    scriptAddress,
  });

  return { datum, provider, scriptAddress, utxo };
}

async function loadCancelledMarket(marketId: string): Promise<{
  datum: MarketDatum;
  provider: RemoteCardanoProvider;
  scriptAddress: string;
  utxo: UTxO;
}> {
  const { network } = getCardanoNetworkConfig();
  const scriptAddress = getMarketScriptAddress(network);
  const provider = new RemoteCardanoProvider();
  const { datum, utxo } = await findMarketUtxo({
    allowedStatuses: ['Cancelled'],
    marketId,
    provider,
    scriptAddress,
  });

  return { datum, provider, scriptAddress, utxo };
}

async function submitPayout(params: {
  action:
    | 'RefundTreasury'
    | { type: 'ClaimOutcome' | 'ClaimPrize' | 'RefundTicket'; ticketIndex: number };
  claimantAddress: string;
  datum: MarketDatum;
  metadata: Record<string, string>;
  payoutLovelace: bigint;
  provider: RemoteCardanoProvider;
  scriptAddress: string;
  utxo: UTxO;
  walletApi: WalletApi;
}): Promise<TransactionResult> {
  const lucid = await createLucid(params.walletApi);
  const remainingAssets = subtractLovelace(params.utxo.assets, params.payoutLovelace);
  let txBuilder = lucid
    .newTx()
    .collectFrom([params.utxo], encodeAction(params.action))
    .attach.SpendingValidator(getMarketValidator())
    .pay.ToAddress(params.claimantAddress, { lovelace: params.payoutLovelace })
    .addSigner(params.claimantAddress);

  if (shouldRelockMarket(params.datum, remainingAssets)) {
    txBuilder = txBuilder.pay.ToContract(
      params.scriptAddress,
      { kind: 'inline', value: encodeMarketDatum(params.datum) },
      remainingAssets,
    );
  }

  const tx = await txBuilder.attachMetadata(674, params.metadata).complete();
  const signedTx = await tx.sign.withWallet().complete();
  const txHash = await signedTx.submit();

  return { txHash };
}

async function resolveUtxoDatum(
  utxo: UTxO,
  provider: RemoteCardanoProvider,
): Promise<string | null> {
  if (utxo.datum) {
    return utxo.datum;
  }

  if (!utxo.datumHash) {
    return null;
  }

  return provider.getDatum(utxo.datumHash);
}

function addLovelace(assets: Assets, lovelace: bigint): Assets {
  return {
    ...assets,
    lovelace: (assets.lovelace ?? 0n) + lovelace,
  };
}

function subtractLovelace(assets: Assets, lovelace: bigint): Assets {
  const nextLovelace = (assets.lovelace ?? 0n) - lovelace;

  if (nextLovelace < 0n) {
    throw new Error('Payout exceeds locked ADA.');
  }

  return {
    ...assets,
    lovelace: nextLovelace,
  };
}

function shouldRelockMarket(datum: MarketDatum, assets: Assets): boolean {
  const hasClaimableValue = getRemainingClaimableLovelace(datum) > 0n;

  if (!hasClaimableValue) {
    return false;
  }

  if ((assets.lovelace ?? 0n) < MIN_MARKET_OUTPUT_LOVELACE) {
    throw new Error('Remaining script value is below the minimum output lovelace.');
  }

  return true;
}

function calculateOutcomePayout(datum: MarketDatum, ticketIndex: number): bigint {
  const ticket = datum.tickets[ticketIndex];

  if (!ticket || !datum.winningOptionIdHex || ticket.optionIdHex !== datum.winningOptionIdHex) {
    throw new Error('Ticket is not eligible for the winning outcome.');
  }

  const totalOutcomePool = getTotalOutcomePool(datum);
  const winningDepositTotal = datum.tickets.reduce(
    (sum, nextTicket) =>
      nextTicket.optionIdHex === datum.winningOptionIdHex
        ? sum + nextTicket.depositLovelace
        : sum,
    0n,
  );

  if (winningDepositTotal <= 0n) {
    throw new Error('Winning outcome has no ticket deposits.');
  }

  const remainingWinningTicketCount = datum.tickets.filter(
    (nextTicket) =>
      nextTicket.optionIdHex === datum.winningOptionIdHex
      && nextTicket.outcomeClaimed === 0n,
  ).length;

  if (remainingWinningTicketCount === 1) {
    return totalOutcomePool - datum.outcomeClaimedLovelace;
  }

  return (totalOutcomePool * ticket.depositLovelace) / winningDepositTotal;
}

function getPrizeWinnerTicketIndex(datum: MarketDatum): number {
  if (!datum.randomnessHex) {
    throw new Error('Market has no randomness seed.');
  }

  if (datum.tickets.length === 0) {
    throw new Error('Market has no prize tickets.');
  }

  const seed = concatBytes(hexToBytes(datum.marketIdHex), hexToBytes(datum.randomnessHex));
  const digest = blake2b(seed, { dkLen: 32 });
  const winner = bytesToBigInt(digest) % BigInt(datum.tickets.length);

  return Number(winner);
}

function getRemainingClaimableLovelace(datum: MarketDatum): bigint {
  const outcomeRemaining = getTotalOutcomePool(datum) - datum.outcomeClaimedLovelace;
  const prizeRemaining = datum.prizeClaimed === 0n ? datum.prizePoolLovelace : 0n;

  return outcomeRemaining + prizeRemaining;
}

function allTicketRefundsClaimed(datum: MarketDatum): boolean {
  return datum.tickets.every((ticket) => ticket.outcomeClaimed === 1n);
}

function toUnixTime(value: bigint): number {
  const unixTime = Number(value);

  if (!Number.isSafeInteger(unixTime) || unixTime < 0) {
    throw new Error(`Invalid transaction validity time: ${value.toString()}`);
  }

  return unixTime;
}

function beforeBoundary(deadlineMs: bigint): bigint {
  return deadlineMs - 1_000n;
}

function afterBoundary(deadlineMs: bigint): bigint {
  return deadlineMs + 1_000n;
}

function assertBefore(deadlineMs: bigint, message: string): void {
  if (BigInt(Date.now()) >= deadlineMs) {
    throw new Error(message);
  }
}

function assertAtOrAfter(deadlineMs: bigint, message: string): void {
  if (BigInt(Date.now()) < deadlineMs) {
    throw new Error(message);
  }
}

function getTotalOutcomePool(datum: MarketDatum): bigint {
  return datum.optionPoolsLovelace.reduce((sum, pool) => sum + pool, 0n);
}

function concatBytes(left: Uint8Array, right: Uint8Array): Uint8Array {
  const result = new Uint8Array(left.length + right.length);
  result.set(left);
  result.set(right, left.length);
  return result;
}

function hexToBytes(hex: string): Uint8Array {
  const normalized = normalizeHex(hex);
  const bytes = normalized.match(/.{1,2}/g)?.map((byte) => Number.parseInt(byte, 16)) ?? [];
  return new Uint8Array(bytes);
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  return bytes.reduce((value, byte) => (value << 8n) + BigInt(byte), 0n);
}
