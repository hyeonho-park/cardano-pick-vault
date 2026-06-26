import { Lucid, type LucidEvolution, type WalletApi } from '@lucid-evolution/lucid';
import { getCardanoNetworkConfig } from '@/shared/config/cardano';
import { RemoteCardanoProvider } from './remoteCardanoProvider';

export async function createLucid(walletApi?: WalletApi): Promise<LucidEvolution> {
  const { network } = getCardanoNetworkConfig();
  const lucid = await Lucid(new RemoteCardanoProvider(), network);

  if (walletApi) {
    lucid.selectWallet.fromAPI(walletApi);
  }

  return lucid;
}
