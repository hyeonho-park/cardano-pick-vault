export async function normalizeAddress(address: string): Promise<string> {
  const { addressFromHexOrBech32 } = await import('@lucid-evolution/lucid');
  const parsedAddress = addressFromHexOrBech32(address);

  return parsedAddress.to_bech32();
}

export async function getPaymentKeyHash(address: string): Promise<string> {
  const { getAddressDetails } = await import('@lucid-evolution/lucid');
  const details = getAddressDetails(address);

  if (!details.paymentCredential || details.paymentCredential.type !== 'Key') {
    throw new Error('지갑 payment key hash를 찾을 수 없습니다.');
  }

  return details.paymentCredential.hash;
}
