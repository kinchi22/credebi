import {
  accountsIn,
  type AccountId,
  type ChartOutput,
  type EntryFormMode,
  type EntryTemplateOutput,
  type Side,
} from '@repo/contracts';
import { hasOneLinePerSide } from './entry-lines';

export type StartingLine = {
  readonly side: Side;
  readonly account: AccountId;
  readonly accountName: string;
  readonly amount: string;
};

export type StartingTemplate = {
  readonly title: string;
  readonly memo: string;
  readonly lines: readonly StartingLine[];
};

export function startingTemplate(template: EntryTemplateOutput, chart: ChartOutput): StartingTemplate {
  const names = new Map(accountsIn(chart).map((account) => [account.id, account.name]));
  return {
    title: template.title,
    memo: template.memo,
    lines: template.lines.flatMap((line) => {
      const accountName = line.account === null ? undefined : names.get(line.account);
      return line.account === null || accountName === undefined
        ? []
        : [{ side: line.side, account: line.account, accountName, amount: line.amount === null ? '' : String(line.amount) }];
    }),
  };
}

export const twoLineAmount = (lines: readonly StartingLine[]): string =>
  lines.find((line) => line.amount !== '')?.amount ?? '';

export const formModeFor = (template: EntryTemplateOutput, chosen: EntryFormMode): EntryFormMode =>
  chosen === 'two-line' && hasOneLinePerSide(template) ? 'two-line' : 'multi-line';
