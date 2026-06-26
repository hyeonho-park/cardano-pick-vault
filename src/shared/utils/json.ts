const BIGINT_MARKER = '__bigint';

export function stringifyWithBigInt(value: unknown): string {
  return JSON.stringify(value, (_key, nextValue) => {
    if (typeof nextValue === 'bigint') {
      return { [BIGINT_MARKER]: nextValue.toString() };
    }

    return nextValue;
  });
}

export function parseWithBigInt(value: string): unknown {
  return JSON.parse(value, (_key, nextValue) => {
    if (
      nextValue
      && typeof nextValue === 'object'
      && Object.keys(nextValue).length === 1
      && typeof nextValue[BIGINT_MARKER] === 'string'
    ) {
      return BigInt(nextValue[BIGINT_MARKER]);
    }

    return nextValue;
  });
}
