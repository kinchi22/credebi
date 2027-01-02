import { type TrendKind } from '@repo/core/entries';

export type TrendSubject = 'balance' | 'change' | 'revenue' | 'expense';

export function trendSubject({ figure, accountType }: TrendKind): TrendSubject {
  return figure === 'amount' ? accountType : figure;
}
