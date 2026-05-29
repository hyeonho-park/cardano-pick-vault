'use client';

import { createContext, useContext } from 'react';
import type { WalletController } from '../hooks/useWalletController';

export const WalletContext = createContext<WalletController | null>(null);

export function useWallet() {
  const context = useContext(WalletContext);

  if (!context) {
    throw new Error('useWallet must be used inside WalletProvider.');
  }

  return context;
}
