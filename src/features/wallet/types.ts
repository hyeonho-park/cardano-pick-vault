import type { WalletApi } from '@lucid-evolution/lucid';

export interface WalletDefinition {
  key: string;
  displayName: string;
}

export interface AvailableWallet extends WalletDefinition {
  isInstalled: boolean;
}

export interface ConnectedWallet {
  key: string;
  displayName: string;
  address: string;
  balanceAda: string;
  networkId: number;
  api: WalletApi;
}

export interface WalletState {
  isClient: boolean;
  isConnecting: boolean;
  connectedWallet: ConnectedWallet | null;
  error: string | null;
}
