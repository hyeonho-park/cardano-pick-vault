import type { CompletedMarketReceipt } from './types';
import verifiedPreviewReceipts from './verified-preview-receipts.json';

export function listVerifiedPreviewReceipts(): CompletedMarketReceipt[] {
  return verifiedPreviewReceipts as CompletedMarketReceipt[];
}

export function findVerifiedPreviewReceipt(marketId: string): CompletedMarketReceipt | null {
  return listVerifiedPreviewReceipts().find((receipt) => receipt.id === marketId) ?? null;
}
