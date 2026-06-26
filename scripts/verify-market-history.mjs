const endpoint = process.env.MARKET_HISTORY_ENDPOINT ?? 'http://localhost:3012';
const expectedSource = process.env.MARKET_HISTORY_EXPECTED_SOURCE;
const expectedMarketIds = [
  'preview-resolve-hardened-20260604-3',
  'preview-hardened-20260604-1',
];
const acceptedSources = new Set(['verified-preview-seed', 'indexer-db']);

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function fetchJson(path) {
  const response = await fetch(new URL(path, endpoint));
  const payload = await response.json();

  return { payload, response };
}

function validateReceipt(receipt) {
  assert(receipt.status === 'completed', `${receipt.id} must be completed`);
  assert(receipt.scriptAddress?.startsWith('addr_test'), `${receipt.id} must include a Preview address`);
  assert(Array.isArray(receipt.transactions), `${receipt.id} must include transactions`);
  assert(receipt.transactions.length > 0, `${receipt.id} must include at least one transaction`);

  const txHashes = new Set();

  for (const transaction of receipt.transactions) {
    assert(
      /^[0-9a-f]{64}$/.test(transaction.txHash),
      `${receipt.id} has invalid tx hash ${transaction.txHash}`,
    );
    assert(!txHashes.has(transaction.txHash), `${receipt.id} repeats tx hash ${transaction.txHash}`);
    txHashes.add(transaction.txHash);
  }
}

const { payload: listPayload, response: listResponse } = await fetchJson('/api/markets/history');

assert(listResponse.status === 200, `history list returned ${listResponse.status}`);
assert(
  expectedSource ? listPayload.source === expectedSource : acceptedSources.has(listPayload.source),
  'history list returned an unexpected source',
);
assert(Array.isArray(listPayload.receipts), 'history list did not return receipts');

const receiptIds = new Set(listPayload.receipts.map((receipt) => receipt.id));

for (const marketId of expectedMarketIds) {
  assert(receiptIds.has(marketId), `history list is missing ${marketId}`);
}

for (const receipt of listPayload.receipts) {
  validateReceipt(receipt);
}

for (const marketId of expectedMarketIds) {
  const { payload, response } = await fetchJson(`/api/markets/history/${marketId}`);
  assert(response.status === 200, `${marketId} returned ${response.status}`);
  assert(
    expectedSource ? payload.source === expectedSource : acceptedSources.has(payload.source),
    `${marketId} returned an unexpected source`,
  );
  assert(payload.receipt?.id === marketId, `${marketId} returned the wrong receipt`);
  validateReceipt(payload.receipt);
}

const { payload: missingPayload, response: missingResponse } = await fetchJson(
  '/api/markets/history/not-a-market',
);

assert(missingResponse.status === 404, `missing market returned ${missingResponse.status}`);
assert(missingPayload.error === 'Market history not found.', 'missing market returned the wrong error');

console.log(`market history verified via ${endpoint}`);
