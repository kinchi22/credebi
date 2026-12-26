import { type Money, type StatementSectionOutput } from '@repo/contracts';
import { shareOfTotal } from '@repo/core/entries';
import { formatAmount } from './amount';
import { formatShare } from './share';

export type FigureWidths = { readonly amount: number; readonly share: number };

const amountsOf = ({ rows }: StatementSectionOutput): readonly Money[] =>
  rows.flatMap((row) => (row.kind === 'group' ? [row.total, ...row.accounts.map(({ total }) => total)] : [row.total]));

export function scaleOfAmounts(amounts: readonly Money[]): number {
  return Math.max(0, ...amounts);
}

export function scaleOfSection(section: StatementSectionOutput): number {
  return scaleOfAmounts(amountsOf(section));
}

export function barLength(amount: Money, scale: number): number | undefined {
  return amount > 0 ? amount / scale : undefined;
}

export function figureWidthsOf(section: StatementSectionOutput): FigureWidths {
  const amounts = amountsOf(section);
  return {
    amount: Math.max(...[section.total, ...amounts].map((amount) => formatAmount(amount).length)),
    share: Math.max(0, ...amounts.map((amount) => formatShare(shareOfTotal(amount, section.total)).length)),
  };
}
