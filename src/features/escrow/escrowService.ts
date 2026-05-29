import type { WalletApi } from '@lucid-evolution/lucid';
import { getCardanoNetworkConfig } from '@/shared/config/cardano';
import type { DepositDraft, ResolutionDraft } from '@/features/markets/types';
import { getPaymentKeyHash } from '@/features/wallet/utils/address';
import { getMarketScriptAddress, getMarketScriptHash } from './contractArtifact';
import { encodeMarketDatum } from './datumCodec';
import { adaToLovelace, utf8ToHex } from './domain';
import { createLucid } from './lucidClient';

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
  oraclePkh?: string;
  treasuryPkh?: string;
  sponsorPrizeAda?: number;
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
}

export const createMarket = EscrowService.createMarket;
export const prepareMarket = EscrowService.prepareMarket;
export const depositToOutcome = EscrowService.depositToOutcome;
export const resolveMarket = EscrowService.resolveMarket;
export const claimOutcome = EscrowService.claimOutcome;
