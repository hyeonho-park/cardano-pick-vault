import { Blockfrost, Lucid, type LucidEvolution, type Network, type WalletApi } from '@lucid-evolution/lucid';

const BLOCKFROST_URLS: Record<Network, string> = {
  Mainnet: 'https://cardano-mainnet.blockfrost.io/api/v0',
  Preprod: 'https://cardano-preprod.blockfrost.io/api/v0',
  Preview: 'https://cardano-preview.blockfrost.io/api/v0',
  Custom: '',
};

export function getConfiguredNetwork(): Network {
  const network = process.env.NEXT_PUBLIC_CARDANO_NETWORK;

  if (network === 'Mainnet' || network === 'Preprod' || network === 'Preview') {
    return network;
  }

  return 'Preview';
}

export async function createLucid(walletApi?: WalletApi): Promise<LucidEvolution> {
  const network = getConfiguredNetwork();
  const projectId = process.env.NEXT_PUBLIC_BLOCKFROST_PROJECT_ID;

  if (!projectId) {
    throw new Error('NEXT_PUBLIC_BLOCKFROST_PROJECT_ID is required for Preview transactions.');
  }

  const lucid = await Lucid(new Blockfrost(BLOCKFROST_URLS[network], projectId), network);

  if (walletApi) {
    lucid.selectWallet.fromAPI(walletApi);
  }

  return lucid;
}
