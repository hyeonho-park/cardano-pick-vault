'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { WalletService } from '../services/walletService';
import type { AvailableWallet, ConnectedWallet, WalletState } from '../types';

const STORAGE_KEY = 'outcome-draw-escrow-wallet';

export interface WalletController extends WalletState {
  availableWallets: AvailableWallet[];
  connectWallet: (walletKey: string) => Promise<void>;
  disconnectWallet: () => void;
  refreshBalance: () => Promise<void>;
  clearError: () => void;
}

export function useWalletController(): WalletController {
  const [state, setState] = useState<WalletState>({
    isClient: false,
    isConnecting: false,
    connectedWallet: null,
    error: null,
  });

  useEffect(() => {
    setState((previousState) => ({ ...previousState, isClient: true }));
  }, []);

  const availableWallets = useMemo<AvailableWallet[]>(() => {
    if (!state.isClient) {
      return [];
    }

    return WalletService.getAvailableWallets();
  }, [state.isClient]);

  const connectWallet = useCallback(async (walletKey: string) => {
    setState((previousState) => ({
      ...previousState,
      isConnecting: true,
      error: null,
    }));

    try {
      const connectedWallet = await WalletService.connect(walletKey);
      localStorage.setItem(STORAGE_KEY, walletKey);
      setState((previousState) => ({
        ...previousState,
        isConnecting: false,
        connectedWallet,
      }));
    } catch (error) {
      setState((previousState) => ({
        ...previousState,
        isConnecting: false,
        error: error instanceof Error ? error.message : '지갑 연결에 실패했습니다.',
      }));
    }
  }, []);

  const disconnectWallet = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setState((previousState) => ({
      ...previousState,
      connectedWallet: null,
      error: null,
    }));
  }, []);

  const refreshBalance = useCallback(async () => {
    const wallet = state.connectedWallet;

    if (!wallet) {
      return;
    }

    const balanceAda = await WalletService.refreshBalance(wallet.api);
    const connectedWallet: ConnectedWallet = {
      ...wallet,
      balanceAda,
    };

    setState((previousState) => ({
      ...previousState,
      connectedWallet,
    }));
  }, [state.connectedWallet]);

  const clearError = useCallback(() => {
    setState((previousState) => ({ ...previousState, error: null }));
  }, []);

  useEffect(() => {
    if (!state.isClient || state.connectedWallet) {
      return;
    }

    const savedWalletKey = localStorage.getItem(STORAGE_KEY);

    if (!savedWalletKey) {
      return;
    }

    WalletService.isWalletEnabled(savedWalletKey)
      .then((isEnabled) => {
        if (isEnabled) {
          void connectWallet(savedWalletKey);
        }
      })
      .catch(() => {
        localStorage.removeItem(STORAGE_KEY);
      });
  }, [connectWallet, state.connectedWallet, state.isClient]);

  return {
    ...state,
    availableWallets,
    connectWallet,
    disconnectWallet,
    refreshBalance,
    clearError,
  };
}
