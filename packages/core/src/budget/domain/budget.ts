import {
  domainError,
  err,
  ok,
  type AccountGroupId,
  type AccountId,
  type DomainError,
  type Money,
  type Result,
} from '@repo/contracts';
import { chartInOrder, type Account, type Chart } from '../../accounts/domain/account';
import { isActiveWithin } from '../../accounts/domain/active-period';
import { type IncomeStatement } from '../../entries/domain/income-statement';
import { type DayRange } from '../../entries/domain/search-range';
import { statementSection, type StatementSection } from '../../entries/domain/statement';
import { addMoney, MONEY_ZERO, money, negateMoney, sumMoney } from '../../money/domain/money';

export type Budget = {
  readonly account: AccountId;
  readonly amount: Money;
};

export type BudgetFigures = {
  readonly budget: Money;
  readonly actual: Money;
};

export type BudgetAccountRow = BudgetFigures & {
  readonly kind: 'account';
  readonly account: AccountId;
  readonly name: string;
};

export type BudgetGroupRow = BudgetFigures & {
  readonly kind: 'group';
  readonly group: AccountGroupId;
  readonly name: string;
  readonly collapsed: boolean;
  readonly accounts: readonly BudgetAccountRow[];
};

export type BudgetSection = BudgetFigures & {
  readonly rows: readonly (BudgetAccountRow | BudgetGroupRow)[];
};

export type BudgetReport = {
  readonly revenue: BudgetSection;
  readonly expense: BudgetSection;
  readonly netIncome: BudgetFigures;
};

export type PlanAccountRow = {
  readonly kind: 'account';
  readonly account: AccountId;
  readonly name: string;
  readonly budget: Money;
};

export type PlanGroupRow = {
  readonly kind: 'group';
  readonly group: AccountGroupId;
  readonly name: string;
  readonly accounts: readonly PlanAccountRow[];
};

export type PlanRow = PlanAccountRow | PlanGroupRow;

export type BudgetPlan = {
  readonly revenue: readonly PlanRow[];
  readonly expense: readonly PlanRow[];
};

export type PlannedTotals = {
  readonly revenue: Money;
  readonly expense: Money;
  readonly netIncome: Money;
  readonly groups: ReadonlyMap<AccountGroupId, Money>;
};

const BUDGETED_TYPES: readonly Account['accountType'][] = ['revenue', 'expense'];

const DIGITS = /^\d*$/;

const isBudgetable = (account: Account, month: DayRange): boolean =>
  BUDGETED_TYPES.includes(account.accountType) && isActiveWithin(account, month);

function budgetsInForce(chart: Chart, month: DayRange, budgets: readonly Budget[]): ReadonlyMap<AccountId, Money> {
  const active = new Set(chart.accounts.filter((account) => isBudgetable(account, month)).map(({ id }) => id));
  return new Map(budgets.filter(({ account }) => active.has(account)).map(({ account, amount }) => [account, amount]));
}

function comparedSection(
  section: StatementSection,
  inForce: ReadonlyMap<AccountId, Money>,
): Result<BudgetSection, DomainError> {
  const compared = ({ account, name, total }: { account: AccountId; name: string; total: Money }): BudgetAccountRow => ({
    kind: 'account',
    account,
    name,
    budget: inForce.get(account) ?? MONEY_ZERO,
    actual: total,
  });
  const rows: (BudgetAccountRow | BudgetGroupRow)[] = [];
  for (const row of section.rows) {
    if (row.kind === 'account') {
      rows.push(compared(row));
    } else {
      const accounts = row.accounts.map(compared);
      const subtotal = sumMoney(accounts.map(({ budget }) => budget));
      if (!subtotal.ok) {
        return subtotal;
      }
      rows.push({
        kind: 'group',
        group: row.group,
        name: row.name,
        collapsed: row.collapsed,
        budget: subtotal.value,
        actual: row.total,
        accounts,
      });
    }
  }
  const total = sumMoney(rows.map(({ budget }) => budget));
  return total.ok ? ok({ budget: total.value, actual: section.total, rows }) : total;
}

export function compareBudgets(
  chart: Chart,
  month: DayRange,
  statement: IncomeStatement,
  budgets: readonly Budget[],
): Result<BudgetReport, DomainError> {
  const inForce = budgetsInForce(chart, month, budgets);
  const revenue = comparedSection(statement.revenue, inForce);
  if (!revenue.ok) {
    return revenue;
  }
  const expense = comparedSection(statement.expense, inForce);
  if (!expense.ok) {
    return expense;
  }
  const netIncome = addMoney(revenue.value.budget, negateMoney(expense.value.budget));
  return netIncome.ok
    ? ok({
        revenue: revenue.value,
        expense: expense.value,
        netIncome: { budget: netIncome.value, actual: statement.netIncome },
      })
    : netIncome;
}

export function percentageOf({ budget, actual }: BudgetFigures): number | null {
  return budget > 0 ? Math.round((actual / budget) * 100) || 0 : null;
}

export function differenceOf({ budget, actual }: BudgetFigures): Result<Money, DomainError> {
  return addMoney(budget < actual ? actual : budget, negateMoney(budget < actual ? budget : actual));
}

export function budgetPlan(
  chart: Chart,
  month: DayRange,
  budgets: readonly Budget[],
): Result<BudgetPlan, DomainError> {
  const nodes = chartInOrder(chart);
  const inForce = budgetsInForce(chart, month, budgets);
  const rowsOf = (accountType: Account['accountType']): Result<PlanRow[], DomainError> => {
    const section = statementSection(nodes, {
      accountType,
      includes: (account) => isActiveWithin(account, month),
      sums: new Map(),
    });
    if (!section.ok) {
      return section;
    }
    const planned = ({ account, name }: { account: AccountId; name: string }): PlanAccountRow => ({
      kind: 'account',
      account,
      name,
      budget: inForce.get(account) ?? MONEY_ZERO,
    });
    return ok(
      section.value.rows.map((row) =>
        row.kind === 'account'
          ? planned(row)
          : { kind: 'group', group: row.group, name: row.name, accounts: row.accounts.map(planned) },
      ),
    );
  };
  const revenue = rowsOf('revenue');
  if (!revenue.ok) {
    return revenue;
  }
  const expense = rowsOf('expense');
  return expense.ok ? ok({ revenue: revenue.value, expense: expense.value }) : expense;
}

export function amountOfText(text: string): Result<Money, DomainError> {
  const amount = DIGITS.test(text) ? money(Number(text)) : undefined;
  return amount?.ok
    ? amount
    : err(domainError('INVALID_AMOUNT', 'A budget is a whole number of 0 or more.'));
}

export function plannedTotals(plan: BudgetPlan, typed: ReadonlyMap<AccountId, string>): PlannedTotals {
  const groups = new Map<AccountGroupId, Money>();
  const sumOf = (amounts: readonly Money[]): Money => {
    const sum = sumMoney(amounts);
    return sum.ok ? sum.value : MONEY_ZERO;
  };
  const amountOf = ({ account }: PlanAccountRow): Money => {
    const amount = amountOfText(typed.get(account) ?? '');
    return amount.ok ? amount.value : MONEY_ZERO;
  };
  const totalOf = (rows: readonly PlanRow[]): Money =>
    sumOf(
      rows.map((row) => {
        if (row.kind === 'account') {
          return amountOf(row);
        }
        const subtotal = sumOf(row.accounts.map(amountOf));
        groups.set(row.group, subtotal);
        return subtotal;
      }),
    );
  const revenue = totalOf(plan.revenue);
  const expense = totalOf(plan.expense);
  const netIncome = addMoney(revenue, negateMoney(expense));
  return { revenue, expense, netIncome: netIncome.ok ? netIncome.value : MONEY_ZERO, groups };
}

export function checkedBudgets(
  chart: Chart,
  month: DayRange,
  amounts: readonly Budget[],
): Result<readonly Budget[], DomainError> {
  const open = new Set(chart.accounts.filter((account) => isBudgetable(account, month)).map(({ id }) => id));
  const named = new Set<AccountId>();
  for (const { account, amount } of amounts) {
    if (!open.has(account) || named.has(account)) {
      return err(
        domainError('INVALID_INPUT', `Account ${account} cannot be given a budget for this month, or is named twice.`),
      );
    }
    named.add(account);
    const whole = money(amount);
    if (!whole.ok || whole.value < 0) {
      return err(domainError('INVALID_AMOUNT', 'A budget is a whole number of 0 or more.'));
    }
  }
  return ok(amounts.filter(({ amount }) => amount > 0));
}
