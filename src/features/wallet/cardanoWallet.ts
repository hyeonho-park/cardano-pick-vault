import type { WalletApi } from '@lucid-evolution/lucid';

export interface BrowserCardanoWallet {
  name?: string;
  icon?: string;
  apiVersion?: string;
  enable: () => Promise<WalletApi>;
  isEnabled?: () => Promise<boolean>;
}

export type BrowserCardano = Record<string, BrowserCardanoWallet | undefined>;

function getBrowserCardano(): BrowserCardano | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }

  return (window as unknown as { cardano?: BrowserCardano }).cardano;
}

export function listInstalledWallets(): string[] {
  const cardano = getBrowserCardano();

  if (!cardano) {
    return [];
  }

  return Object.entries(cardano)
    .filter(([, wallet]) => typeof wallet?.enable === 'function')
    .map(([key]) => key)
    .sort();
}

export async function enableWallet(walletKey: string): Promise<WalletApi> {
  const wallet = getBrowserCardano()?.[walletKey];

  if (!wallet) {
    throw new Error(`Cardano wallet is not installed: ${walletKey}`);
  }

  return wallet.enable();
}
