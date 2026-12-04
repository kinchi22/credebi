import { type AccountGroupId, type AccountId } from '@repo/contracts';

export const EDGE_PARTS = ['future-and-backdated', 'large-amounts', 'sparse-time-series'] as const;

export type EdgePart = (typeof EDGE_PARTS)[number];

export type Ref = {
  readonly id: AccountId | AccountGroupId;
  readonly name: string;
};

export type Total = {
  readonly of: Ref;
  readonly total: number;
};

export const total = (of: Ref, amount: number): Total => ({ of, total: amount });

export type Share = {
  readonly of: Ref;
  readonly share: number | 'undefined';
};

export type IncomeExpectation = {
  readonly kind: 'income';
  readonly from: string;
  readonly to: string;
  readonly accounts?: readonly Total[];
  readonly groups?: readonly Total[];
  readonly revenue?: number;
  readonly expense?: number;
  readonly netIncome?: number;
  readonly shares?: readonly Share[];
  readonly absent?: readonly Ref[];
  readonly ungrouped?: readonly Ref[];
};

export type BalancesExpectation = {
  readonly kind: 'balances';
  readonly on: string;
  readonly accounts?: readonly Total[];
  readonly absent?: readonly Ref[];
};

export type TrendMonthExpectation = {
  readonly assets: number;
  readonly liabilities: number;
  readonly netWorth: number;
};

export type TrendExpectation = {
  readonly kind: 'trend';
  readonly from: string;
  readonly to: string;
  readonly count: number;
  readonly months: Readonly<Record<string, TrendMonthExpectation>>;
};

export type FoundEntry = {
  readonly date: string;
  readonly title: string;
  readonly total: number;
};

export type SearchExpectation = {
  readonly kind: 'search';
  readonly from?: string;
  readonly to?: string;
  readonly account?: Ref;
  readonly title?: string;
  readonly memo?: string;
  readonly entries: readonly FoundEntry[];
};

export type Expectation =
  | IncomeExpectation
  | BalancesExpectation
  | TrendExpectation
  | SearchExpectation;

export type Case = {
  readonly id: string;
  readonly purpose: string;
  readonly seedUser: string;
  readonly accounts: readonly string[];
  readonly entries: readonly string[];
  readonly days: readonly string[];
  readonly expected: readonly Expectation[];
};

const amounts = (named: readonly Total[]): string =>
  named.map(({ of, total: amount }) => `${of.name} ${String(amount)}`).join(', ');

const share = (value: number | 'undefined'): string =>
  value === 'undefined' ? 'undefined' : `${String(value)}%`;

const names = (refs: readonly Ref[]): string => refs.map(({ name }) => name).join(', ');

function incomeLines(expectation: IncomeExpectation): readonly string[] {
  const { accounts, groups, revenue, expense, netIncome, shares, absent, ungrouped } = expectation;
  const totals = [
    revenue === undefined ? undefined : `total revenue ${String(revenue)}`,
    expense === undefined ? undefined : `total expense ${String(expense)}`,
    netIncome === undefined ? undefined : `Net income ${String(netIncome)}`,
  ].filter((part) => part !== undefined);
  return [
    ...(accounts === undefined ? [] : [`Accounts: ${amounts(accounts)}`]),
    ...(groups === undefined ? [] : [`Account groups: ${amounts(groups)}`]),
    ...(totals.length === 0 ? [] : [totals.join(', ')]),
    ...(shares === undefined
      ? []
      : [
          `Shares: ${shares.map((each) => `${each.of.name} ${share(each.share)}`).join(', ')}`,
        ]),
    ...(absent === undefined ? [] : [`Not shown: ${names(absent)}`]),
    ...(ungrouped === undefined ? [] : [`Shown outside any group: ${names(ungrouped)}`]),
  ];
}

export function describeExpectation(expectation: Expectation): readonly string[] {
  switch (expectation.kind) {
    case 'income':
      return [
        `Income statement ${expectation.from} to ${expectation.to}`,
        ...incomeLines(expectation).map((line) => `  ${line}`),
      ];
    case 'balances':
      return [
        `Assets and liabilities on ${expectation.on}`,
        ...(expectation.accounts === undefined ? [] : [`  Balances: ${amounts(expectation.accounts)}`]),
        ...(expectation.absent === undefined ? [] : [`  Not shown: ${names(expectation.absent)}`]),
      ];
    case 'trend':
      return [
        `Assets and liabilities trend ${expectation.from} to ${expectation.to}, ${String(expectation.count)} months`,
        ...Object.entries(expectation.months).map(
          ([month, { assets, liabilities, netWorth }]) =>
            `  ${month}: assets ${String(assets)}, liabilities ${String(liabilities)}, Net worth ${String(netWorth)}`,
        ),
      ];
    case 'search': {
      const criteria = [
        ...(['from', 'to', 'title', 'memo'] as const)
          .filter((key) => expectation[key] !== undefined)
          .map((key) => `${key} ${JSON.stringify(expectation[key])}`),
        ...(expectation.account === undefined ? [] : [`account ${JSON.stringify(expectation.account.name)}`]),
      ].join(', ');
      return [
        `Entry search ${criteria === '' ? 'with no criteria' : criteria}, latest day first`,
        ...(expectation.entries.length === 0
          ? ['  No Entry']
          : expectation.entries.map(
              ({ date, title, total }) => `  ${date} ${JSON.stringify(title)} ${String(total)}`,
            )),
      ];
    }
  }
}

export function formatCase(each: Case): string {
  return [
    each.id,
    `  Purpose: ${each.purpose}`,
    `  Seed User: ${each.seedUser}`,
    `  Accounts: ${each.accounts.length === 0 ? 'none' : each.accounts.join('; ')}`,
    `  Days: ${each.days.join(', ')}`,
    '  Entries:',
    ...each.entries.map((entry) => `    ${entry}`),
    '  Expected:',
    ...each.expected.flatMap((expectation) =>
      describeExpectation(expectation).map((line) => `    ${line}`),
    ),
  ].join('\n');
}

export function formatCatalog(
  scenarios: readonly (readonly [string, number])[],
  cases: readonly Case[],
  header: string,
): string {
  return [
    'Scenarios',
    ...scenarios.map(([name, version]) => `  ${name} (version ${String(version)})`),
    '',
    header,
    '',
    ...cases.map(formatCase).flatMap((text) => [text, '']),
  ]
    .join('\n')
    .trimEnd();
}
