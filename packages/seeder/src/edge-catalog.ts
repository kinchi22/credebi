import { type AccountGroupId, type AccountId, type RepeatRule, type Side, type TrendUnit } from '@repo/contracts';

export const EDGE_PARTS = [
  'future-and-backdated',
  'large-amounts',
  'sparse-time-series',
  'entry-template-limit',
  'scale-break',
  'income-statement-trend',
  'recurring-entries',
] as const;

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
  readonly share: number | undefined;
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
  readonly fixedExpense?: number;
  readonly variableExpense?: number;
  readonly shares?: readonly Share[];
  readonly absent?: readonly Ref[];
  readonly ungrouped?: readonly Ref[];
};

export type BalancesExpectation = {
  readonly kind: 'balances';
  readonly on: string;
  readonly accounts?: readonly Total[];
  readonly groups?: readonly Total[];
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

export type IncomeTrendAmounts = {
  readonly revenue: number;
  readonly expense: number;
  readonly netIncome: number;
};

export type IncomeTrendPeriodExpectation = IncomeTrendAmounts & {
  readonly from: string;
  readonly to: string;
  readonly partial: boolean;
};

export type IncomeTrendExpectation = {
  readonly kind: 'income-trend';
  readonly from: string;
  readonly to: string;
  readonly unit: TrendUnit;
  readonly total: IncomeTrendAmounts;
  readonly periods: readonly IncomeTrendPeriodExpectation[];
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

export type ExpectedTemplateLine = {
  readonly account: Ref | null;
  readonly side: Side;
  readonly amount: number | null;
};

export type ExpectedTemplate = {
  readonly title: string;
  readonly memo: string;
  readonly repeat?: RepeatRule | null;
  readonly lines: readonly ExpectedTemplateLine[];
};

export type TemplatesExpectation = {
  readonly kind: 'templates';
  readonly templates: readonly ExpectedTemplate[];
  readonly listed?: number;
  readonly refusesAnother?: boolean;
};

export type ExpectedRecurring = {
  readonly title: string;
  readonly day: string;
  readonly due: boolean;
};

export type RecurringExpectation = {
  readonly kind: 'recurring';
  readonly on: string;
  readonly rows: readonly ExpectedRecurring[];
};

export type Figures = {
  readonly budget: number;
  readonly actual: number;
  readonly percentage: number | null;
};

export type BudgetFiguresOf = Figures & { readonly of: Ref };

export const figures = (budget: number, actual: number, percentage: number | null): Figures => ({
  budget,
  actual,
  percentage,
});

export type BudgetExpectation = {
  readonly kind: 'budget';
  readonly from: string;
  readonly to: string;
  readonly accounts?: readonly BudgetFiguresOf[];
  readonly revenue?: Figures;
  readonly expense?: Figures;
  readonly netIncome?: Figures;
  readonly plannedExpense?: number;
  readonly absent?: readonly Ref[];
  readonly unbudgetedMonths?: readonly string[];
};

export type AccountTrendExpectation = {
  readonly kind: 'account-trend';
  readonly account: Ref;
  readonly from: string;
  readonly to: string;
  readonly title?: string;
  readonly figure: 'balance' | 'change' | 'amount';
  readonly days: Readonly<Record<string, number>>;
  readonly change: number;
  readonly balance?: number;
};

export type Expectation =
  | IncomeExpectation
  | BalancesExpectation
  | TrendExpectation
  | IncomeTrendExpectation
  | SearchExpectation
  | AccountTrendExpectation
  | TemplatesExpectation
  | RecurringExpectation
  | BudgetExpectation;

export type Case = {
  readonly id: string;
  readonly purpose: string;
  readonly seedUser: string;
  readonly accounts: readonly string[];
  readonly entries: readonly string[];
  readonly templates: readonly string[];
  readonly budgets: readonly string[];
  readonly days: readonly string[];
  readonly expected: readonly Expectation[];
};

const amounts = (named: readonly Total[]): string =>
  named.map(({ of, total: amount }) => `${of.name} ${String(amount)}`).join(', ');

const share = (value: number | undefined): string =>
  value === undefined ? 'undefined' : `${String(value)}%`;

const names = (refs: readonly Ref[]): string => refs.map(({ name }) => name).join(', ');

function incomeLines(expectation: IncomeExpectation): readonly string[] {
  const { accounts, groups, revenue, expense, netIncome, fixedExpense, variableExpense, shares, absent, ungrouped } =
    expectation;
  const totals = [
    revenue === undefined ? undefined : `total revenue ${String(revenue)}`,
    expense === undefined ? undefined : `total expense ${String(expense)}`,
    fixedExpense === undefined ? undefined : `fixed expense ${String(fixedExpense)}`,
    variableExpense === undefined ? undefined : `variable expense ${String(variableExpense)}`,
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

const describeTemplateLines = (lines: readonly ExpectedTemplateLine[]): string =>
  lines
    .map(
      ({ account, side, amount }) =>
        `${side} ${account === null ? 'no Account' : account.name} ${amount === null ? 'blank' : String(amount)}`,
    )
    .join(', ');

const describeRepeat = ({ every, firstDay, monthEnd, weekend }: RepeatRule): string =>
  `every ${every} from ${firstDay}${monthEnd ? ', last day of the month' : ''}, weekend ${weekend}`;

export const describeTemplate = ({ title, memo, repeat = null, lines }: ExpectedTemplate): string =>
  `${JSON.stringify(title)}${memo === '' ? '' : ` (${JSON.stringify(memo)})`}${repeat === null ? '' : ` [${describeRepeat(repeat)}]`}: ${describeTemplateLines(lines)}`;

const describeFigures = ({ budget, actual, percentage }: Figures): string =>
  `budget ${String(budget)} actual ${String(actual)} ${percentage === null ? 'no percentage' : `${String(percentage)}%`}`;

function budgetReportLines({ accounts, revenue, expense, netIncome, plannedExpense, absent, unbudgetedMonths }: BudgetExpectation): readonly string[] {
  const totals = [
    revenue === undefined ? undefined : `total revenue ${describeFigures(revenue)}`,
    expense === undefined ? undefined : `total expense ${describeFigures(expense)}`,
    netIncome === undefined ? undefined : `Net income ${describeFigures(netIncome)}`,
    plannedExpense === undefined ? undefined : `total expense budget ${String(plannedExpense)}`,
  ].filter((part) => part !== undefined);
  return [
    ...(accounts === undefined
      ? []
      : [`Accounts: ${accounts.map((each) => `${each.of.name} ${describeFigures(each)}`).join(', ')}`]),
    ...totals,
    ...(absent === undefined ? [] : [`Not shown: ${names(absent)}`]),
    ...(unbudgetedMonths === undefined ? [] : [`Unbudgeted months: ${unbudgetedMonths.join(', ')}`]),
  ];
}

const describeTrendAmounts = ({ revenue, expense, netIncome }: IncomeTrendAmounts): string =>
  `revenue ${String(revenue)}, expense ${String(expense)}, Net income ${String(netIncome)}`;

const describePeriod = (period: IncomeTrendPeriodExpectation): string => {
  const { from, to, partial } = period;
  return `${from}${to === from ? '' : ` to ${to}`}${partial ? ' (partial)' : ''}: ${describeTrendAmounts(period)}`;
};

function accountTrendLines(expectation: AccountTrendExpectation): readonly string[] {
  const { account, from, to, title, figure, days, change, balance } = expectation;
  const term = title === undefined ? '' : `, title ${JSON.stringify(title)}`;
  const last = balance === undefined ? '' : `, last balance ${String(balance)}`;
  return [
    `Account trend of ${JSON.stringify(account.name)} from ${from} to ${to}${term}, daily ${figure}`,
    `  ${Object.entries(days)
      .map(([day, amount]) => `${day} ${String(amount)}`)
      .join(', ')}`,
    `  net change ${String(change)}${last}`,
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
        ...(expectation.groups === undefined ? [] : [`  Account groups: ${amounts(expectation.groups)}`]),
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
    case 'income-trend':
      return [
        `Income statement trend ${expectation.from} to ${expectation.to} by ${expectation.unit}`,
        `  total: ${describeTrendAmounts(expectation.total)}`,
        ...expectation.periods.map((period) => `  ${describePeriod(period)}`),
      ];
    case 'templates':
      return [
        `Frequent entries${expectation.listed === undefined ? '' : `, ${String(expectation.listed)} listed`}${expectation.refusesAnother === true ? ', another refused as over the limit' : ''}`,
        ...expectation.templates.map((template) => `  ${describeTemplate(template)}`),
      ];
    case 'recurring':
      return [
        `Recurring entries on ${expectation.on}`,
        ...expectation.rows.map(
          ({ title, day, due }) => `  ${JSON.stringify(title)} shows ${day}, ${due ? 'due' : 'not due'}`,
        ),
      ];
    case 'budget':
      return [
        `Budget page ${expectation.from}${expectation.to === expectation.from ? '' : ` to ${expectation.to}`}`,
        ...budgetReportLines(expectation).map((line) => `  ${line}`),
      ];
    case 'account-trend':
      return accountTrendLines(expectation);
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
    `  Days: ${each.days.length === 0 ? 'none' : each.days.join(', ')}`,
    '  Entries:',
    ...each.entries.map((entry) => `    ${entry}`),
    ...(each.templates.length === 0 ? [] : ['  Frequent entries:', ...each.templates.map((template) => `    ${template}`)]),
    ...(each.budgets.length === 0 ? [] : ['  Budgets:', ...each.budgets.map((budget) => `    ${budget}`)]),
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
