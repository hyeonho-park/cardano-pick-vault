import type { CompletedMarketReceipt, MarketHistorySnapshot } from '../types';
import { listVerifiedPreviewReceipts } from '../verified-preview-receipts';
import {
  findDatabaseMarketReceipt,
  listDatabaseMarketHistory,
} from './databaseMarketHistoryStore';

type MarketHistoryStoreKind = 'seed' | 'database';

export function getMarketHistoryStoreKind(): MarketHistoryStoreKind {
  return process.env.MARKET_HISTORY_STORE === 'database' ? 'database' : 'seed';
}

export function listMarketHistory(): MarketHistorySnapshot {
  return {
    receipts: listVerifiedPreviewReceipts(),
    source: 'verified-preview-seed',
  };
}

export function listCompletedMarketReceipts(): CompletedMarketReceipt[] {
  return listMarketHistory().receipts;
}

export function findCompletedMarketReceipt(marketId: string): CompletedMarketReceipt | null {
  return listCompletedMarketReceipts().find((receipt) => receipt.id === marketId) ?? null;
}

export async function listConfiguredMarketHistory(): Promise<MarketHistorySnapshot> {
  if (getMarketHistoryStoreKind() === 'database') {
    return listDatabaseMarketHistory();
  }

  return listMarketHistory();
}

export async function findConfiguredCompletedMarketReceipt(
  marketId: string,
): Promise<CompletedMarketReceipt | null> {
  if (getMarketHistoryStoreKind() === 'database') {
    return findDatabaseMarketReceipt(marketId);
  }

  return findCompletedMarketReceipt(marketId);
}

export function validateMarketHistory(snapshot = listMarketHistory()): string[] {
  const errors: string[] = [];
  const marketIds = new Set<string>();
  const txHashes = new Set<string>();

  for (const receipt of snapshot.receipts) {
    if (marketIds.has(receipt.id)) {
      errors.push(`Duplicate market receipt id: ${receipt.id}`);
    }

    marketIds.add(receipt.id);

    if (receipt.status !== 'completed') {
      errors.push(`Receipt ${receipt.id} must be completed.`);
    }

    if (receipt.transactions.length === 0) {
      errors.push(`Receipt ${receipt.id} has no transactions.`);
    }

    for (const transaction of receipt.transactions) {
      if (!/^[0-9a-f]{64}$/.test(transaction.txHash)) {
        errors.push(`Receipt ${receipt.id} has an invalid tx hash: ${transaction.txHash}`);
      }

      const txKey = `${receipt.id}:${transaction.txHash}`;

      if (txHashes.has(txKey)) {
        errors.push(`Receipt ${receipt.id} repeats tx hash: ${transaction.txHash}`);
      }

      txHashes.add(txKey);
    }
  }

  return errors;
}
