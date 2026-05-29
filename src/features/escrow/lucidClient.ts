import { Blockfrost, Lucid, type LucidEvolution, type WalletApi } from '@lucid-evolution/lucid';
import { getBlockfrostProjectId, getCardanoNetworkConfig } from '@/shared/config/cardano';

export async function createLucid(walletApi?: WalletApi): Promise<LucidEvolution> {
  const { blockfrostUrl, network } = getCardanoNetworkConfig();
  const projectId = getBlockfrostProjectId();

  if (!projectId) {
    throw new Error('NEXT_PUBLIC_BLOCKFROST_PROJECT_ID is required for Preview transactions.');
  }

  const lucid = await Lucid(new Blockfrost(blockfrostUrl, projectId), network);

  if (walletApi) {
    lucid.selectWallet.fromAPI(walletApi);
  }

  return lucid;
}
