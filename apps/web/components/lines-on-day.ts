import { accountsIn, type AccountId, type AccountOutput, type ChartOutput, type Side } from '@repo/contracts';
import { isActiveWithin } from '@repo/core/accounts';
import { draftLinesInOrder, type DayRange } from '@repo/core/entries';

export type Offered = {
  readonly chart: ChartOutput;
  readonly ids: ReadonlySet<AccountId>;
};

function chartOn(
  chart: ChartOutput,
  days: string | DayRange | undefined,
  kept: ReadonlySet<AccountId>,
): ChartOutput {
  if (days === undefined || days === '') {
    return chart;
  }
  const range = typeof days === 'string' ? { from: days, to: days } : days;
  return chart.flatMap((node): ChartOutput => {
    const offers = (account: AccountOutput): boolean => isActiveWithin(account, range) || kept.has(account.id);
    if (node.kind === 'account') {
      return offers(node.account) ? [node] : [];
    }
    const accounts = node.accounts.filter(offers);
    return accounts.length === 0 ? [] : [{ ...node, accounts }];
  });
}

export function offeredOn(
  chart: ChartOutput,
  days: string | DayRange | undefined,
  kept: readonly AccountId[] = [],
): Offered {
  const offered = chartOn(chart, days, new Set(kept));
  return { chart: offered, ids: new Set(accountsIn(offered).map((account) => account.id)) };
}

export type AccountLine = {
  readonly side: Side;
  readonly account: AccountId;
};

export type NamedLine = AccountLine & {
  readonly accountName: string;
};

export const isLine =
  (side: Side, account: AccountId) =>
  (line: AccountLine): boolean =>
    line.side === side && line.account === account;

export type LinesOnDay<Line extends AccountLine> = {
  readonly counted: readonly Line[];
  readonly notActive: readonly Line[];
};

export function linesOnDay<Line extends AccountLine>(
  offered: Offered,
  lines: readonly Line[],
): LinesOnDay<Line> {
  const inOrder = draftLinesInOrder(lines);
  return {
    counted: inOrder.filter((line) => offered.ids.has(line.account)),
    notActive: inOrder.filter((line) => !offered.ids.has(line.account)),
  };
}

export const linesWithoutDay = <Line extends AccountLine>(lines: readonly Line[]): LinesOnDay<Line> => ({
  counted: draftLinesInOrder(lines),
  notActive: [],
});

export const lineHoldingSubmit = <Line extends AccountLine>(
  lines: LinesOnDay<Line>,
): Line | undefined => lines.notActive[0];

