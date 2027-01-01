import { andThen, ok, type AccountId, type DomainError, type Money, type Result } from '@repo/contracts';
import { chartInOrder, type Account, type Chart } from '../../accounts/domain/account';
import { isActiveWithin } from '../../accounts/domain/active-period';
import { addMoney, negateMoney, sumMoney } from '../../money/domain/money';
import { type DayRange } from './search-range';
import {
  asPastTheLimit,
  statementSection,
  sumsByAccount,
  type AccountSums,
  type StatementAccount,
  type StatementGroup,
  type StatementSection,
} from './statement';

export type IncomeStatementAccount = StatementAccount & { readonly fixed: boolean };

export type IncomeStatementGroup = Omit<StatementGroup, 'accounts'> & {
  readonly accounts: readonly IncomeStatementAccount[];
};

export type IncomeStatementRow = IncomeStatementAccount | IncomeStatementGroup;

export type IncomeStatementSection = {
  readonly total: Money;
  readonly fixed: Money;
  readonly variable: Money;
  readonly rows: readonly IncomeStatementRow[];
};

export type IncomeStatement = {
  readonly revenue: IncomeStatementSection;
  readonly expense: IncomeStatementSection;
  readonly netIncome: Money;
};

export function fixedAndVariableParts(
  total: Money,
  fixedAmounts: readonly Money[],
): Result<{ readonly fixed: Money; readonly variable: Money }, DomainError> {
  return andThen(sumMoney(fixedAmounts), (fixed) =>
    andThen(addMoney(total, negateMoney(fixed)), (variable) => ok({ fixed, variable })),
  );
}

function withVariability(
  { total, rows }: StatementSection,
  fixedAccounts: ReadonlySet<AccountId>,
): Result<IncomeStatementSection, DomainError> {
  const marked = (row: StatementAccount): IncomeStatementAccount => ({
    ...row,
    fixed: fixedAccounts.has(row.account),
  });
  const markedRows = rows.map((row) =>
    row.kind === 'account' ? marked(row) : { ...row, accounts: row.accounts.map(marked) },
  );
  const parts = fixedAndVariableParts(
    total,
    markedRows
      .flatMap((row) => (row.kind === 'account' ? [row] : row.accounts))
      .filter((row) => row.fixed)
      .map((row) => row.total),
  );
  return parts.ok ? ok({ total, ...parts.value, rows: markedRows }) : parts;
}

function summedStatement(
  chart: Chart,
  range: DayRange,
  sums: readonly AccountSums[],
): Result<IncomeStatement, DomainError> {
  const nodes = chartInOrder(chart);
  const scope = {
    includes: (account: Account, named: AccountSums | undefined) =>
      named !== undefined || isActiveWithin(account, range),
    sums: sumsByAccount(sums),
  };
  const fixedAccounts = new Set(chart.accounts.filter((account) => account.fixed).map(({ id }) => id));
  const sectionOf = (accountType: 'revenue' | 'expense'): Result<IncomeStatementSection, DomainError> => {
    const section = statementSection(nodes, { ...scope, accountType });
    return section.ok ? withVariability(section.value, fixedAccounts) : section;
  };
  const revenue = sectionOf('revenue');
  if (!revenue.ok) {
    return revenue;
  }
  const expense = sectionOf('expense');
  if (!expense.ok) {
    return expense;
  }
  const netIncome = addMoney(revenue.value.total, negateMoney(expense.value.total));
  return netIncome.ok
    ? ok({ revenue: revenue.value, expense: expense.value, netIncome: netIncome.value })
    : netIncome;
}

export function incomeStatement(
  chart: Chart,
  range: DayRange,
  sums: readonly AccountSums[],
): Result<IncomeStatement, DomainError> {
  return asPastTheLimit(summedStatement(chart, range, sums));
}
