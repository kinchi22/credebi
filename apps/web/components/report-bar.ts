import { type Money, type StatementSectionOutput } from '@repo/contracts';
import { shareOfTotal } from '@repo/core/entries';
import { formatAmount } from './amount';
import { formatShare } from './share';

export type FigureWidths = { readonly amount: number; readonly share: number };

export type BarScale = { readonly scale: number; readonly hasBreak: boolean };

const amountsOf = ({ rows }: StatementSectionOutput): readonly Money[] =>
  rows.flatMap((row) => (row.kind === 'group' ? [row.total, ...row.accounts.map(({ total }) => total)] : [row.total]));

const BREAK_RATIO = 5;

const accountAmountsOf = ({ rows }: StatementSectionOutput): readonly Money[] =>
  rows.flatMap((row) => (row.kind === 'group' ? row.accounts.map(({ total }) => total) : [row.total]));

export function scaleOfAmounts(amounts: readonly Money[]): number {
  return Math.max(0, ...amounts);
}

export function scaleOfSection(section: StatementSectionOutput): number {
  return scaleOfAmounts(amountsOf(section));
}

export function scaleWithBreaksOfSection(section: StatementSectionOutput): BarScale {
  const amounts = amountsOf(section).toSorted((one, other) => other - one);
  const accounts = accountAmountsOf(section).filter((amount) => amount > 0);
  const belowGap = amounts.findLast((next, index) => {
    const above = amounts[index - 1] ?? 0;
    return (
      above >= BREAK_RATIO * next &&
      accounts.filter((amount) => amount >= above).length < accounts.filter((amount) => amount <= next).length
    );
  });
  const largest = scaleOfSection(section);
  const scale = belowGap ?? largest;
  return { scale, hasBreak: scale < largest };
}

export function isBroken(amount: Money, scale: number): boolean {
  return amount > scale;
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
