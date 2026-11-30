export const NO_SHARE = String.fromCodePoint(0x2014);

export function formatShare(share: number | undefined): string {
  if (share === undefined) {
    return NO_SHARE;
  }
  const text = share.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${text === '-0.0' ? '0.0' : text}%`;
}
