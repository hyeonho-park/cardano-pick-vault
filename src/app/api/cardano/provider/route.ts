import { NextResponse } from 'next/server';
import { parseWithBigInt, stringifyWithBigInt } from '@/shared/utils/json';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const PROVIDER_METHOD_NAMES = [
  'awaitTx',
  'evaluateTx',
  'getDatum',
  'getDelegation',
  'getProtocolParameters',
  'getUtxoByUnit',
  'getUtxos',
  'getUtxosByOutRef',
  'getUtxosWithUnit',
  'submitTx',
] as const;

const PROVIDER_METHODS = new Set<string>(PROVIDER_METHOD_NAMES);

type ProviderMethod = (typeof PROVIDER_METHOD_NAMES)[number];

interface ProviderRequest {
  args?: unknown[];
  method?: ProviderMethod;
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = parseWithBigInt(await request.text()) as ProviderRequest;

    if (!body.method || !PROVIDER_METHODS.has(body.method)) {
      return createJsonResponse({ error: 'Unsupported Cardano provider method.' }, 400);
    }

    const { createCardanoProvider } = await import('@/features/escrow/cardanoProvider');
    const provider = createCardanoProvider();
    const providerMethod = provider[body.method] as (...args: unknown[]) => Promise<unknown>;
    const result = await providerMethod.apply(provider, body.args ?? []);

    return createJsonResponse({ result });
  } catch (error) {
    return createJsonResponse(
      { error: error instanceof Error ? error.message : 'Cardano provider request failed.' },
      500,
    );
  }
}

function createJsonResponse(body: unknown, status = 200): Response {
  return new NextResponse(stringifyWithBigInt(body), {
    headers: { 'Content-Type': 'application/json' },
    status,
  });
}
