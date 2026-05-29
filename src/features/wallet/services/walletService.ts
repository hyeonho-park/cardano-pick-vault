import type { WalletApi } from '@lucid-evolution/lucid';
import { getCardanoNetworkConfig } from '@/shared/config/cardano';
import type { AvailableWallet, ConnectedWallet } from '../types';
import { normalizeAddress } from '../utils/address';
import { SUPPORTED_WALLETS } from '../walletDefinitions';

interface BrowserCardanoWallet {
  name?: string;
  icon?: string;
  apiVersion?: string;
  enable: () => Promise<WalletApi>;
  isEnabled?: () => Promise<boolean>;
}

type BrowserCardano = Record<string, BrowserCardanoWallet | undefined>;

function getBrowserCardano(): BrowserCardano | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }

  return (window as unknown as { cardano?: BrowserCardano }).cardano;
}

export class WalletService {
  static getAvailableWallets(): AvailableWallet[] {
    const cardano = getBrowserCardano();

    return SUPPORTED_WALLETS.map((wallet) => ({
      ...wallet,
      isInstalled: Boolean(cardano?.[wallet.key]?.enable),
    }));
  }

  static async isWalletEnabled(walletKey: string): Promise<boolean> {
    const wallet = getBrowserCardano()?.[walletKey];

    if (!wallet?.isEnabled) {
      return false;
    }

    try {
      return await wallet.isEnabled();
    } catch {
      return false;
    }
  }

  static async connect(walletKey: string): Promise<ConnectedWallet> {
    const definition = SUPPORTED_WALLETS.find((wallet) => wallet.key === walletKey);
    const wallet = getBrowserCardano()?.[walletKey];

    if (!wallet) {
      throw new Error(`${definition?.displayName ?? walletKey} 지갑이 설치되지 않았습니다.`);
    }

    const api = await wallet.enable();
    const networkId = await api.getNetworkId();
    const expectedNetwork = getCardanoNetworkConfig();

    if (networkId !== expectedNetwork.networkId) {
      throw new Error(`${expectedNetwork.network} 네트워크로 전환해주세요.`);
    }

    const [usedAddresses, unusedAddresses, changeAddress, balance] = await Promise.all([
      api.getUsedAddresses(),
      api.getUnusedAddresses(),
      api.getChangeAddress(),
      api.getBalance(),
    ]);

    return {
      key: walletKey,
      displayName: definition?.displayName ?? wallet.name ?? walletKey,
      address: await normalizeAddress(
        pickDisplayAddress(usedAddresses, unusedAddresses, changeAddress),
      ),
      balanceAda: lovelaceCborToAda(balance),
      networkId,
      api,
    };
  }

  static async refreshBalance(api: WalletApi): Promise<string> {
    const balance = await api.getBalance();
    return lovelaceCborToAda(balance);
  }
}

function pickDisplayAddress(
  usedAddresses: string[],
  unusedAddresses: string[],
  changeAddress: string,
): string {
  const address = usedAddresses[0] ?? unusedAddresses[0] ?? changeAddress;

  if (!address) {
    throw new Error('지갑 주소를 찾을 수 없습니다.');
  }

  return address;
}

function lovelaceCborToAda(balance: string): string {
  const lovelace = parseLovelace(balance);
  return (Number(lovelace) / 1_000_000).toFixed(6);
}

function parseLovelace(value: string): bigint {
  if (!value) {
    return 0n;
  }

  if (value.startsWith('1b') && value.length === 18) {
    return BigInt(`0x${value.slice(2)}`);
  }

  if (/^[0-9]+$/.test(value)) {
    return BigInt(value);
  }

  if (/^[0-9a-fA-F]+$/.test(value)) {
    return BigInt(`0x${value}`);
  }

  return 0n;
}
