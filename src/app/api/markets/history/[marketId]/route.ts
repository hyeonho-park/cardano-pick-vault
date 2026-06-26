import { NextResponse } from 'next/server';
import {
  findConfiguredCompletedMarketReceipt,
  listConfiguredMarketHistory,
  validateMarketHistory,
} from '@/features/markets/services/marketHistoryService';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface MarketHistoryRouteProps {
  params: Promise<{
    marketId: string;
  }>;
}

export async function GET(_request: Request, { params }: MarketHistoryRouteProps): Promise<Response> {
  const history = await listConfiguredMarketHistory();
  const errors = validateMarketHistory(history);

  if (errors.length > 0) {
    return NextResponse.json({ errors }, { status: 500 });
  }

  const { marketId } = await params;
  const receipt = await findConfiguredCompletedMarketReceipt(marketId);

  if (!receipt) {
    return NextResponse.json({ error: 'Market history not found.' }, { status: 404 });
  }

  return NextResponse.json({ receipt, source: history.source });
}
