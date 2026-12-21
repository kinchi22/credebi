import { accountsIn, type AccountId, type ChartOutput, type TitleLine } from '@repo/contracts';
import { draftLinesInOrder } from '@repo/core/entries';
import { hasOneLinePerSide } from './entry-lines';
import { type AccountLine, type NamedLine } from './lines-on-day';

export type FormLines =
  | {
      readonly mode: 'two-line';
      readonly debit: AccountId | undefined;
      readonly credit: AccountId | undefined;
      readonly amount: string;
    }
  | {
      readonly mode: 'multi-line';
      readonly lines: readonly unknown[];
    };

export type PrefilledLine = NamedLine & {
  readonly amount: string;
};

export function prefilledLines(
  chart: ChartOutput,
  lines: readonly (AccountLine & { readonly amount: string })[],
): readonly PrefilledLine[] {
  const names = new Map(accountsIn(chart).map((account) => [account.id, account.name]));
  return lines.map((line) => ({
    side: line.side,
    account: line.account,
    accountName: names.get(line.account) ?? '',
    amount: line.amount,
  }));
}

export type Prefill =
  | { readonly outcome: 'kept' }
  | { readonly outcome: 'needs-multi-line' }
  | { readonly outcome: 'filled'; readonly lines: readonly PrefilledLine[] };

const isEmpty = (form: FormLines): boolean =>
  form.mode === 'two-line'
    ? form.debit === undefined && form.credit === undefined && form.amount.trim() === ''
    : form.lines.length === 0;

export function prefillFrom(
  form: FormLines,
  source: readonly TitleLine[],
  chart: ChartOutput,
): Prefill {
  if (!isEmpty(form)) {
    return { outcome: 'kept' };
  }
  if (form.mode === 'two-line' && !hasOneLinePerSide({ lines: source })) {
    return { outcome: 'needs-multi-line' };
  }
  return {
    outcome: 'filled',
    lines: prefilledLines(
      chart,
      draftLinesInOrder(source).map((line) => ({ ...line, amount: String(line.amount) })),
    ),
  };
}
