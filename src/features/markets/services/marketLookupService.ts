import type { UTxO } from '@lucid-evolution/lucid';
import { getMarketScriptAddress } from '@/features/escrow/contractArtifact';
import { decodeMarketDatum } from '@/features/escrow/datumCodec';
import { hexToUtf8, LOVELACE_PER_ADA } from '@/features/escrow/domain';
import { RemoteCardanoProvider } from '@/features/escrow/remoteCardanoProvider';
import { getCardanoNetworkConfig } from '@/shared/config/cardano';
import type { MarketSummary } from '../types';

export interface ChainMarketSummary extends MarketSummary {
  scriptAddress: string;
  txHash: string;
}

const MARKET_STATUS_BY_DATUM = {
  Open: 'open',
  Resolved: 'resolved',
  Finalized: 'finalized',
  Cancelled: 'closed',
} as const;

export async function listOnChainMarkets(): Promise<ChainMarketSummary[]> {
  const { network } = getCardanoNetworkConfig();
  const scriptAddress = getMarketScriptAddress(network);
  const provider = new RemoteCardanoProvider();
  const utxos = await provider.getUtxos(scriptAddress);
  const markets: ChainMarketSummary[] = [];

  for (const utxo of utxos) {
    const datumCbor = await resolveUtxoDatum(utxo, provider);

    if (!datumCbor) {
      continue;
    }

    markets.push(toChainMarketSummary({ datumCbor, scriptAddress, utxo }));
  }

  return markets;
}

export async function findOnChainMarket(marketId: string): Promise<ChainMarketSummary | null> {
  const markets = await listOnChainMarkets();
  return markets.find((market) => market.id === marketId) ?? null;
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

function toChainMarketSummary(input: {
  datumCbor: string;
  scriptAddress: string;
  utxo: UTxO;
}): ChainMarketSummary {
  const datum = decodeMarketDatum(input.datumCbor);
  const decodedMarketId = hexToUtf8(datum.marketIdHex);
  const outcomeOptions = datum.outcomeOptionIdsHex.map((optionIdHex, index) => ({
    id: hexToUtf8(optionIdHex),
    label: humanizeOptionId(hexToUtf8(optionIdHex)),
    poolAda: Number(datum.optionPoolsLovelace[index] ?? 0n) / Number(LOVELACE_PER_ADA),
  }));

  return {
    id: decodedMarketId,
    title: decodedMarketId,
    description: 'Recovered from the Preview script UTxO datum.',
    category: 'Preview',
    status: MARKET_STATUS_BY_DATUM[datum.status],
    closeAt: `Preview slot ${datum.closeAtSlot.toString()}`,
    outcomeOptions,
    prizePoolAda: Number(datum.prizePoolLovelace) / Number(LOVELACE_PER_ADA),
    ticketCount: Number(datum.ticketCount),
    winningOptionId: datum.winningOptionIdHex ? hexToUtf8(datum.winningOptionIdHex) : undefined,
    randomnessHex: datum.randomnessHex ?? undefined,
    txHash: input.utxo.txHash,
    scriptAddress: input.scriptAddress,
  };
}

function humanizeOptionId(optionId: string): string {
  return optionId
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
