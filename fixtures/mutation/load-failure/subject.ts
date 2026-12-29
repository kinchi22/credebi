function required(name: string): string {
  if (name === '') {
    throw new Error();
  }
  return name;
}

export const ledgerName = required('General');

export function isOverdrawn(balanceMinor: number): boolean {
  return balanceMinor < 0;
}
