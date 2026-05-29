export function truncateMiddle(value: string, visibleChars = 8): string {
  if (value.length <= visibleChars * 2 + 3) {
    return value;
  }

  return `${value.slice(0, visibleChars)}...${value.slice(-visibleChars)}`;
}

export function formatAda(value: string | number): string {
  const numericValue = typeof value === 'number' ? value : Number(value);

  if (!Number.isFinite(numericValue)) {
    return '0 ADA';
  }

  return `${numericValue.toLocaleString(undefined, {
    maximumFractionDigits: 6,
    minimumFractionDigits: numericValue === 0 ? 0 : 2,
  })} ADA`;
}
