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

    const [address, balance] = await Promise.all([readDisplayAddress(api), api.getBalance()]);

    return {
      key: walletKey,
      displayName: definition?.displayName ?? wallet.name ?? walletKey,
      address,
      balanceAda: await lovelaceCborToAda(balance),
      networkId,
      api,
    };
  }

  static async refreshBalance(api: WalletApi): Promise<string> {
    const balance = await api.getBalance();
    return lovelaceCborToAda(balance);
  }
}

async function readDisplayAddress(api: WalletApi): Promise<string> {
  const [changeAddress, unusedAddresses, usedAddresses] = await Promise.all([
    safeWalletRead(() => api.getChangeAddress(), ''),
    safeWalletRead(() => api.getUnusedAddresses(), []),
    safeWalletRead(() => api.getUsedAddresses(), []),
  ]);

  const address = [changeAddress, ...unusedAddresses, ...usedAddresses].find(Boolean);

  if (!address) {
    throw new Error(
      '지갑에서 주소를 아직 제공하지 않았습니다. Lace의 Receive 화면에서 주소를 생성한 뒤 다시 연결해주세요.',
    );
  }

  return normalizeAddress(address);
}

async function safeWalletRead<T>(read: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await read();
  } catch {
    return fallback;
  }
}

async function lovelaceCborToAda(balance: string): Promise<string> {
  const lovelace = await parseLovelace(balance);
  return formatLovelace(lovelace);
}

async function parseLovelace(value: string): Promise<bigint> {
  if (!value) {
    return 0n;
  }

  try {
    const { CML } = await import('@lucid-evolution/lucid');
    const parsedValue = CML.Value.from_cbor_hex(value);
    const lovelace = parsedValue.coin();
    parsedValue.free();

    return lovelace;
  } catch {
    return parseLegacyLovelace(value);
  }
}

function parseLegacyLovelace(value: string): bigint {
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

function formatLovelace(lovelace: bigint): string {
  const ada = lovelace / 1_000_000n;
  const fraction = (lovelace % 1_000_000n).toString().padStart(6, '0');

  return `${ada}.${fraction}`;
}
