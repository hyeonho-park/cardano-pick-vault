import { MarketDetailView } from '@/features/markets/components/MarketDetailView';
import { sampleMarkets } from '@/features/markets/sample-data';
import {
  findCompletedMarketReceipt,
  listCompletedMarketReceipts,
} from '@/features/markets/services/marketHistoryService';

interface MarketDetailPageProps {
  params: Promise<{
    marketId: string;
  }>;
}

export function generateStaticParams() {
  return [...sampleMarkets, ...listCompletedMarketReceipts()].map((market) => ({
    marketId: market.id,
  }));
}

export default async function MarketDetailPage({ params }: MarketDetailPageProps) {
  const { marketId } = await params;
  const market =
    sampleMarkets.find((candidate) => candidate.id === marketId) ??
    findCompletedMarketReceipt(marketId);

  return <MarketDetailView initialMarket={market ?? null} marketId={marketId} />;
}
