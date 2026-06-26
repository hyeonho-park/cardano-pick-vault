import type { CompletedMarketReceipt, MarketHistorySnapshot } from '../types';

interface MarketHistoryResponse {
  errors?: string[];
  receipts?: CompletedMarketReceipt[];
  source?: MarketHistorySnapshot['source'];
}

interface MarketHistoryReceiptResponse {
  error?: string;
  errors?: string[];
  receipt?: CompletedMarketReceipt;
  source?: MarketHistorySnapshot['source'];
}

export async function fetchMarketHistory(
  endpoint = '/api/markets/history',
): Promise<MarketHistorySnapshot> {
  const response = await fetch(endpoint);
  const payload = (await response.json()) as MarketHistoryResponse;

  if (!response.ok || payload.errors?.length) {
    throw new Error(payload.errors?.join(', ') ?? 'Market history request failed.');
  }

  return {
    receipts: payload.receipts ?? [],
    source: payload.source ?? 'verified-preview-seed',
  };
}

export async function fetchCompletedMarketReceipt(
  marketId: string,
): Promise<CompletedMarketReceipt | null> {
  const response = await fetch(`/api/markets/history/${encodeURIComponent(marketId)}`);
  const payload = (await response.json()) as MarketHistoryReceiptResponse;

  if (response.status === 404) {
    return null;
  }

  if (!response.ok || payload.errors?.length || payload.error) {
    throw new Error(payload.errors?.join(', ') ?? payload.error ?? 'Market history request failed.');
  }

  return payload.receipt ?? null;
}
