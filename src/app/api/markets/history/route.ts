import { NextResponse } from 'next/server';
import {
  listConfiguredMarketHistory,
  validateMarketHistory,
} from '@/features/markets/services/marketHistoryService';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(): Promise<Response> {
  const history = await listConfiguredMarketHistory();
  const errors = validateMarketHistory(history);

  if (errors.length > 0) {
    return NextResponse.json({ errors }, { status: 500 });
  }

  return NextResponse.json(history);
}
