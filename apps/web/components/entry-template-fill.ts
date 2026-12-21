import {
  accountsIn,
  type AccountId,
  sideSchema,
  type ChartOutput,
  type EntryFormMode,
  type EntryTemplateLineOutput,
  type EntryTemplateOutput,
} from '@repo/contracts';
import { hasOneLinePerSide } from './entry-lines';
import { type PrefilledLine } from './title-prefill';

export type TemplateFill =
  | { readonly outcome: 'needs-multi-line' }
  | {
      readonly outcome: 'filled';
      readonly title: string;
      readonly memo: string;
      readonly lines: readonly PrefilledLine[];
    };

const amountText = (amount: EntryTemplateLineOutput['amount'] | undefined): string =>
  amount === null || amount === undefined ? '' : String(amount);

export function fillFromTemplate(
  mode: EntryFormMode,
  template: EntryTemplateOutput,
  chart: ChartOutput,
): TemplateFill {
  const twoLine = mode === 'two-line';
  if (twoLine && !hasOneLinePerSide(template)) {
    return { outcome: 'needs-multi-line' };
  }
  const names = new Map<AccountId | null, string>(
    accountsIn(chart).map((account) => [account.id, account.name]),
  );
  const shared = amountText(template.lines.find((line) => line.amount !== null)?.amount);
  const ordered = twoLine
    ? sideSchema.options.flatMap((side) => template.lines.filter((line) => line.side === side))
    : template.lines;
  return {
    outcome: 'filled',
    title: template.title,
    memo: template.memo,
    lines: ordered.flatMap(({ side, account, amount }) => {
      const accountName = names.get(account);
      return account === null || accountName === undefined
        ? []
        : [{ side, account, accountName, amount: twoLine ? shared : amountText(amount) }];
    }),
  };
}
