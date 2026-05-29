'use client';

import { formatAda, truncateMiddle } from '@/shared/utils/format';
import { useWallet } from '../context/WalletContext';

export function WalletConnect() {
  const {
    availableWallets,
    connectedWallet,
    isClient,
    isConnecting,
    error,
    connectWallet,
    disconnectWallet,
    clearError,
  } = useWallet();

  if (!isClient) {
    return <div className="wallet-panel compact">Loading wallets</div>;
  }

  if (connectedWallet) {
    return (
      <div className="wallet-panel">
        <div>
          <strong>{connectedWallet.displayName}</strong>
          <span>{truncateMiddle(connectedWallet.address, 10)}</span>
          <span>{formatAda(connectedWallet.balanceAda)}</span>
        </div>
        <button className="ghost-button" onClick={disconnectWallet} type="button">
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <div className="wallet-panel">
      <div>
        <strong>Connect wallet</strong>
        <span>Preview network required</span>
      </div>
      <div className="wallet-list">
        {availableWallets.map((wallet) => (
          <button
            className="secondary-button"
            disabled={!wallet.isInstalled || isConnecting}
            key={wallet.key}
            onClick={() => void connectWallet(wallet.key)}
            type="button"
          >
            {wallet.displayName}
          </button>
        ))}
      </div>
      {error ? (
        <button className="inline-error" onClick={clearError} type="button">
          {error}
        </button>
      ) : null}
    </div>
  );
}
