import {
  domainError,
  err,
  ok,
  type AccountGroupId,
  type AccountId,
  type DomainError,
  type Money,
  type Result,
  amountTextSchema,
  typedAmountSchema,
} from '@repo/contracts';
import { chartInOrder, type Account, type Chart } from '../../accounts/domain/account';
import { isActiveWithin } from '../../accounts/domain/active-period';
import { type IncomeStatement } from '../../entries/domain/income-statement';
import { type DayRange } from '../../entries/domain/search-range';
import { type StatementSection } from '../../entries/domain/statement';
import { addMoney, MONEY_ZERO, money, negateMoney, scaleMoney, sumMoney } from '../../money/domain/money';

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
  readonly lastBudget: Money;
  readonly lastActual: Money;
};

export type PlanGroupRow = {
  readonly kind: 'group';
  readonly group: AccountGroupId;
  readonly name: string;
  readonly lastActual: Money;
  readonly accounts: readonly PlanAccountRow[];
};

export type PlanRow = PlanAccountRow | PlanGroupRow;

export type BudgetPlan = {
  readonly revenue: readonly PlanRow[];
  readonly expense: readonly PlanRow[];
  readonly lastMonth: { readonly revenue: Money; readonly expense: Money } | null;
};

export type LastMonth = {
  readonly range: DayRange;
  readonly budgets: readonly Budget[];
  readonly statement: IncomeStatement;
};

export type PlannedTotals = {
  readonly revenue: Money | undefined;
  readonly expense: Money | undefined;
  readonly netIncome: Money | undefined;
  readonly groups: ReadonlyMap<AccountGroupId, Money | undefined>;
};

const BUDGETED_TYPES: readonly Account['accountType'][] = ['revenue', 'expense'];

const NOT_AN_AMOUNT = domainError('INVALID_AMOUNT', 'A budget is a whole number of 0 or more.');

const PAST_THE_LIMIT = domainError('INVALID_AMOUNT', 'The budgets of a month add up past what an amount can hold.');

const isBudgetable = (account: Account, month: DayRange): boolean =>
  BUDGETED_TYPES.includes(account.accountType) && isActiveWithin(account, month);

function budgetableTypes(chart: Chart, month: DayRange): ReadonlyMap<AccountId, Account['accountType']> {
  return new Map(
    chart.accounts
      .filter((account) => isBudgetable(account, month))
      .map(({ id, accountType }) => [id, accountType]),
  );
}

function budgetsInForce(chart: Chart, month: DayRange, budgets: readonly Budget[]): ReadonlyMap<AccountId, Money> {
  const open = budgetableTypes(chart, month);
  return new Map(budgets.filter(({ account }) => open.has(account)).map(({ account, amount }) => [account, amount]));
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
  const percentage = scaleMoney(actual, 100, budget);
  return percentage.ok ? percentage.value : null;
}

export function differenceOf({ budget, actual }: BudgetFigures): Result<Money, DomainError> {
  const signed = addMoney(actual, negateMoney(budget));
  return signed.ok ? money(Math.abs(signed.value)) : signed;
}

function actualsOf({ revenue, expense }: IncomeStatement): ReadonlyMap<AccountId, Money> {
  return new Map(
    [...revenue.rows, ...expense.rows]
      .flatMap((row) => (row.kind === 'account' ? [row] : row.accounts))
      .map(({ account, total }) => [account, total]),
  );
}

export function budgetPlan(
  chart: Chart,
  month: DayRange,
  budgets: readonly Budget[],
  last: LastMonth | null,
): Result<BudgetPlan, DomainError> {
  const nodes = chartInOrder(chart);
  const inForce = budgetsInForce(chart, month, budgets);
  const lastInForce =
    last === null ? new Map<AccountId, Money>() : budgetsInForce(chart, last.range, last.budgets);
  const actuals = last === null ? new Map<AccountId, Money>() : actualsOf(last.statement);
  const offered = (accountType: Account['accountType'], accounts: readonly Account[]): PlanAccountRow[] =>
    accounts
      .filter((account) => account.accountType === accountType && isBudgetable(account, month))
      .map(({ id, name }) => ({
        kind: 'account',
        account: id,
        name,
        budget: inForce.get(id) ?? MONEY_ZERO,
        lastBudget: lastInForce.get(id) ?? MONEY_ZERO,
        lastActual: actuals.get(id) ?? MONEY_ZERO,
      }));
  const sectionOf = (
    accountType: Account['accountType'],
  ): Result<{ readonly rows: readonly PlanRow[]; readonly lastActual: Money }, DomainError> => {
    const rows: PlanRow[] = [];
    for (const node of nodes) {
      if (node.kind === 'account') {
        rows.push(...offered(accountType, [node.account]));
        continue;
      }
      const accounts = offered(accountType, node.accounts);
      if (accounts.length === 0) {
        continue;
      }
      const subtotal = sumMoney(accounts.map(({ lastActual }) => lastActual));
      if (!subtotal.ok) {
        return subtotal;
      }
      rows.push({ kind: 'group', group: node.group.id, name: node.group.name, lastActual: subtotal.value, accounts });
    }
    const total = sumMoney(rows.map(({ lastActual }) => lastActual));
    return total.ok ? ok({ rows, lastActual: total.value }) : total;
  };
  const revenue = sectionOf('revenue');
  if (!revenue.ok) {
    return revenue;
  }
  const expense = sectionOf('expense');
  if (!expense.ok) {
    return expense;
  }
  return ok({
    revenue: revenue.value.rows,
    expense: expense.value.rows,
    lastMonth: last === null ? null : { revenue: revenue.value.lastActual, expense: expense.value.lastActual },
  });
}

const accountRowsOf = (rows: readonly PlanRow[]): readonly PlanAccountRow[] =>
  rows.flatMap((row) => (row.kind === 'account' ? [row] : row.accounts));

export function planAccounts({ revenue, expense }: Pick<BudgetPlan, 'revenue' | 'expense'>): readonly PlanAccountRow[] {
  return [...accountRowsOf(expense), ...accountRowsOf(revenue)];
}

export function typedFrom(
  plan: Pick<BudgetPlan, 'revenue' | 'expense'>,
  figure: 'budget' | 'lastBudget',
): ReadonlyMap<AccountId, string> {
  return new Map(
    planAccounts(plan).map((row) => [row.account, row[figure] === 0 ? '' : String(row[figure])]),
  );
}

export function amountOfText(text: string): Result<Money, DomainError> {
  const typed = typedAmountSchema.safeParse(text === '' ? '0' : text);
  return typed.success ? ok(typed.data) : err(NOT_AN_AMOUNT);
}

function summed(amounts: readonly Result<Money, DomainError>[]): Result<Money, DomainError> {
  const known: Money[] = [];
  for (const amount of amounts) {
    if (!amount.ok) {
      return amount;
    }
    known.push(amount.value);
  }
  return sumMoney(known);
}

const shownTotal = (total: Result<Money, DomainError>): Money | undefined => (total.ok ? total.value : undefined);

export function plannedTotals(plan: Pick<BudgetPlan, 'revenue' | 'expense'>, typed: ReadonlyMap<AccountId, string>): PlannedTotals {
  const groups = new Map<AccountGroupId, Money | undefined>();
  const amountOf = ({ account }: PlanAccountRow): Result<Money, DomainError> => {
    const text = typed.get(account) ?? '';
    const amount = amountOfText(text);
    return amount.ok || amountTextSchema.safeParse(text).success ? amount : ok(MONEY_ZERO);
  };
  const totalOf = (rows: readonly PlanRow[]): Result<Money, DomainError> =>
    summed(
      rows.map((row) => {
        if (row.kind === 'account') {
          return amountOf(row);
        }
        const subtotal = summed(row.accounts.map(amountOf));
        groups.set(row.group, shownTotal(subtotal));
        return subtotal;
      }),
    );
  const revenue = totalOf(plan.revenue);
  const expense = totalOf(plan.expense);
  const netIncome = summed([revenue, expense.ok ? ok(negateMoney(expense.value)) : expense]);
  return { revenue: shownTotal(revenue), expense: shownTotal(expense), netIncome: shownTotal(netIncome), groups };
}

export function checkedBudgets(
  chart: Chart,
  month: DayRange,
  amounts: readonly Budget[],
): Result<readonly Budget[], DomainError> {
  const open = budgetableTypes(chart, month);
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
      return err(NOT_AN_AMOUNT);
    }
  }
  for (const accountType of BUDGETED_TYPES) {
    const section = amounts.filter(({ account }) => open.get(account) === accountType);
    if (!sumMoney(section.map(({ amount }) => amount)).ok) {
      return err(PAST_THE_LIMIT);
    }
  }
  return ok(amounts.filter(({ amount }) => amount > 0));
}
