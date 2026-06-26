import type { Network } from '@lucid-evolution/lucid';

export interface CardanoNetworkConfig {
  network: Network;
  networkId: number;
  blockfrostUrl: string;
  koiosUrl: string;
}

export type CardanoProviderKind = 'blockfrost' | 'koios';

export const CARDANO_NETWORKS: Record<Exclude<Network, 'Custom'>, CardanoNetworkConfig> = {
  Mainnet: {
    network: 'Mainnet',
    networkId: 1,
    blockfrostUrl: 'https://cardano-mainnet.blockfrost.io/api/v0',
    koiosUrl: 'https://api.koios.rest/api/v1',
  },
  Preprod: {
    network: 'Preprod',
    networkId: 0,
    blockfrostUrl: 'https://cardano-preprod.blockfrost.io/api/v0',
    koiosUrl: 'https://preprod.koios.rest/api/v1',
  },
  Preview: {
    network: 'Preview',
    networkId: 0,
    blockfrostUrl: 'https://cardano-preview.blockfrost.io/api/v0',
    koiosUrl: 'https://preview.koios.rest/api/v1',
  },
};

export function getCardanoNetworkConfig(): CardanoNetworkConfig {
  const configuredNetwork = process.env.NEXT_PUBLIC_CARDANO_NETWORK;

  if (
    configuredNetwork === 'Mainnet' ||
    configuredNetwork === 'Preprod' ||
    configuredNetwork === 'Preview'
  ) {
    return CARDANO_NETWORKS[configuredNetwork];
  }

  return CARDANO_NETWORKS.Preview;
}

export function getBlockfrostProjectId(): string {
  return process.env.NEXT_PUBLIC_BLOCKFROST_PROJECT_ID ?? '';
}

export function getCardanoProviderKind(): CardanoProviderKind {
  const configuredProvider = process.env.NEXT_PUBLIC_CARDANO_PROVIDER;

  if (configuredProvider === 'blockfrost' || configuredProvider === 'koios') {
    return configuredProvider;
  }

  return 'koios';
}

export function getKoiosToken(): string | undefined {
  return process.env.NEXT_PUBLIC_KOIOS_TOKEN || undefined;
}
