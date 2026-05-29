'use client';

import type { ReactNode } from 'react';
import { WalletContext } from '../context/WalletContext';
import { useWalletController } from '../hooks/useWalletController';

interface WalletProviderProps {
  children: ReactNode;
}

export function WalletProvider({ children }: WalletProviderProps) {
  const wallet = useWalletController();

  return <WalletContext.Provider value={wallet}>{children}</WalletContext.Provider>;
}
