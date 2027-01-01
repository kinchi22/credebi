import {
  andThen,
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
import { monthsOf, type MonthRange, type MonthSums } from '../../entries/domain/assets-and-liabilities-trend';
import {
  fixedAndVariableParts,
  type IncomeStatement,
  type IncomeStatementAccount,
  type IncomeStatementSection,
} from '../../entries/domain/income-statement';
import { calendarMonth, type DayRange } from '../../entries/domain/search-range';
import { asPastTheLimit } from '../../entries/domain/statement';
import { readAmountText } from '../../money/domain/amount-expression';
import { addMoney, MONEY_ZERO, money, negateMoney, scaleMoney, sumMoney } from '../../money/domain/money';

export type Budget = {
  readonly account: AccountId;
  readonly amount: Money;
};

export type MonthBudget = Budget & {
  readonly month: string;
};

export type BudgetFigures = {
  readonly budget: Money;
  readonly actual: Money;
};

export type BudgetAccountRow = BudgetFigures & {
  readonly kind: 'account';
  readonly account: AccountId;
  readonly name: string;
  readonly fixed: boolean;
};

export type BudgetGroupRow = BudgetFigures & {
  readonly kind: 'group';
  readonly group: AccountGroupId;
  readonly name: string;
  readonly collapsed: boolean;
  readonly accounts: readonly BudgetAccountRow[];
};

export type BudgetSection = BudgetFigures & {
  readonly fixed: BudgetFigures;
  readonly variable: BudgetFigures;
  readonly rows: readonly (BudgetAccountRow | BudgetGroupRow)[];
};

export type ComparedBudgets = {
  readonly revenue: BudgetSection;
  readonly expense: BudgetSection;
  readonly netIncome: BudgetFigures;
};

export type BudgetReport = ComparedBudgets & {
  readonly unbudgetedMonths: readonly string[];
};

export type PlanAccountRow = {
  readonly kind: 'account';
  readonly account: AccountId;
  readonly name: string;
  readonly fixed: boolean;
  readonly budget: Money;
  readonly lastBudget: Money;
  readonly lastActual: Money;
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
  readonly hasLastMonth: boolean;
};

export type PlanSections = Pick<BudgetPlan, 'revenue' | 'expense'>;

export type LastMonth = {
  readonly range: DayRange;
  readonly budgets: readonly Budget[];
  readonly statement: IncomeStatement;
};

export type PlannedParts = {
  readonly fixed: Money | undefined;
  readonly variable: Money | undefined;
};

export type PlannedTotals = {
  readonly revenue: Money | undefined;
  readonly expense: Money | undefined;
  readonly netIncome: Money | undefined;
  readonly groups: ReadonlyMap<AccountGroupId, Money | undefined>;
  readonly parts: Readonly<Record<'revenue' | 'expense', PlannedParts>>;
};

const BUDGETED_TYPES: readonly Account['accountType'][] = ['revenue', 'expense'];

const NOT_AN_AMOUNT = domainError('INVALID_AMOUNT', 'A budget is a whole number of 0 or more.');

const PAST_THE_LIMIT = domainError('INVALID_AMOUNT', 'The budgets of a month add up past what an amount can hold.');

export const hasBudgets = (accountType: Account['accountType']): boolean => BUDGETED_TYPES.includes(accountType);

const isBudgetable = (account: Account, month: DayRange): boolean =>
  hasBudgets(account.accountType) && isActiveWithin(account, month);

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

function countedBudgets(chart: Chart, budgets: readonly MonthBudget[]): readonly MonthBudget[] {
  const accounts = new Map(chart.accounts.map((account) => [account.id, account]));
  return budgets.filter(({ month, account }) => {
    const held = accounts.get(account);
    return held !== undefined && isBudgetable(held, calendarMonth(`${month}-01`));
  });
}

function budgetsSummed(
  chart: Chart,
  budgets: readonly MonthBudget[],
): Result<ReadonlyMap<AccountId, Money>, DomainError> {
  const sums = new Map<AccountId, Money>();
  for (const { account, amount } of countedBudgets(chart, budgets)) {
    const sum = addMoney(sums.get(account) ?? MONEY_ZERO, amount);
    if (!sum.ok) {
      return sum;
    }
    sums.set(account, sum.value);
  }
  return ok(sums);
}

export function monthsWithoutBudget(
  chart: Chart,
  range: MonthRange,
  budgets: readonly MonthBudget[],
): readonly string[] {
  const planned = new Set(
    countedBudgets(chart, budgets)
      .filter(({ amount }) => amount > 0)
      .map(({ month }) => month),
  );
  return monthsOf(range).filter((month) => !planned.has(month));
}

export function unbudgetedMonths(
  chart: Chart,
  withoutBudget: readonly string[],
  actuals: readonly MonthSums[],
): readonly string[] {
  const budgetable = new Set(
    chart.accounts.filter(({ accountType }) => hasBudgets(accountType)).map(({ id }) => id),
  );
  const moved = new Set(
    actuals
      .filter(({ account, debit, credit }) => budgetable.has(account) && debit !== credit)
      .map(({ month }) => month),
  );
  return withoutBudget.filter((month) => moved.has(month));
}

function comparedSection(
  section: IncomeStatementSection,
  budgeted: ReadonlyMap<AccountId, Money>,
): Result<BudgetSection, DomainError> {
  const compared = ({ account, name, total, fixed }: IncomeStatementAccount): BudgetAccountRow => ({
    kind: 'account',
    account,
    name,
    fixed,
    budget: budgeted.get(account) ?? MONEY_ZERO,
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
  return andThen(sumMoney(rows.map(({ budget }) => budget)), (budget) => {
    const budgetedFixed = accountsIn(rows)
      .filter((row) => row.fixed)
      .map((row) => row.budget);
    return andThen(fixedAndVariableParts(budget, budgetedFixed), ({ fixed, variable }) =>
      ok({
        budget,
        actual: section.total,
        fixed: { budget: fixed, actual: section.fixed },
        variable: { budget: variable, actual: section.variable },
        rows,
      }),
    );
  });
}

function summedComparison(
  chart: Chart,
  statement: IncomeStatement,
  budgets: readonly MonthBudget[],
): Result<ComparedBudgets, DomainError> {
  const summedUp = budgetsSummed(chart, budgets);
  if (!summedUp.ok) {
    return summedUp;
  }
  const revenue = comparedSection(statement.revenue, summedUp.value);
  if (!revenue.ok) {
    return revenue;
  }
  const expense = comparedSection(statement.expense, summedUp.value);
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

export function compareBudgets(
  chart: Chart,
  statement: IncomeStatement,
  budgets: readonly MonthBudget[],
): Result<ComparedBudgets, DomainError> {
  return asPastTheLimit(summedComparison(chart, statement, budgets));
}

export function percentageOf({ budget, actual }: BudgetFigures): number | null {
  const percentage = scaleMoney(actual, 100, budget);
  return percentage.ok ? percentage.value : null;
}

export function differenceOf({ budget, actual }: BudgetFigures): Result<Money, DomainError> {
  const signed = addMoney(actual, negateMoney(budget));
  return signed.ok ? money(Math.abs(signed.value)) : signed;
}

function accountsIn<Row extends { readonly kind: 'account' }>(
  rows: readonly (Row | { readonly kind: 'group'; readonly accounts: readonly Row[] })[],
): readonly Row[] {
  return rows.flatMap((row) => (row.kind === 'account' ? [row] : row.accounts));
}

function actualsOf({ revenue, expense }: IncomeStatement): ReadonlyMap<AccountId, Money> {
  return new Map(accountsIn([...revenue.rows, ...expense.rows]).map(({ account, total }) => [account, total]));
}

export function budgetPlan(
  chart: Chart,
  month: DayRange,
  budgets: readonly Budget[],
  last: LastMonth | null,
): BudgetPlan {
  const nodes = chartInOrder(chart);
  const inForce = budgetsInForce(chart, month, budgets);
  const lastInForce =
    last === null ? new Map<AccountId, Money>() : budgetsInForce(chart, last.range, last.budgets);
  const actuals = last === null ? new Map<AccountId, Money>() : actualsOf(last.statement);
  const offered = (accountType: Account['accountType'], accounts: readonly Account[]): PlanAccountRow[] =>
    accounts
      .filter((account) => account.accountType === accountType && isBudgetable(account, month))
      .map(({ id, name, fixed }) => ({
        kind: 'account',
        account: id,
        name,
        fixed,
        budget: inForce.get(id) ?? MONEY_ZERO,
        lastBudget: lastInForce.get(id) ?? MONEY_ZERO,
        lastActual: actuals.get(id) ?? MONEY_ZERO,
      }));
  const rowsOf = (accountType: Account['accountType']): PlanRow[] =>
    nodes.flatMap((node): PlanRow[] => {
      if (node.kind === 'account') {
        return offered(accountType, [node.account]);
      }
      const accounts = offered(accountType, node.accounts);
      return accounts.length === 0 ? [] : [{ kind: 'group', group: node.group.id, name: node.group.name, accounts }];
    });
  return { revenue: rowsOf('revenue'), expense: rowsOf('expense'), hasLastMonth: last !== null };
}

export function planAccounts({ revenue, expense }: PlanSections): readonly PlanAccountRow[] {
  return accountsIn([...expense, ...revenue]);
}

export function amountTextsOf(plan: PlanSections, figure: 'budget' | 'lastBudget'): ReadonlyMap<AccountId, string> {
  return new Map(planAccounts(plan).map((row) => [row.account, row[figure] === 0 ? '' : String(row[figure])]));
}

const readPlanned = (text: string | undefined): Result<Money, DomainError> =>
  text ? readAmountText(text) : ok(MONEY_ZERO);

export function amountOfText(text: string): Result<Money, DomainError> {
  const amount = readPlanned(text);
  return amount.ok ? amount : err(NOT_AN_AMOUNT);
}

const comparable = (text: string): Money | string => {
  const amount = amountOfText(text);
  return amount.ok ? amount.value : text;
};

export function amountsChanged(
  saved: ReadonlyMap<AccountId, string>,
  typed: ReadonlyMap<AccountId, string>,
): boolean {
  return [...typed].some(([account, text]) => comparable(text) !== comparable(saved.get(account) ?? ''));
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

export function plannedTotals(plan: PlanSections, typed: ReadonlyMap<AccountId, string>): PlannedTotals {
  const groups = new Map<AccountGroupId, Money | undefined>();
  const amountOf = ({ account }: PlanAccountRow): Result<Money, DomainError> => {
    const amount = readPlanned(typed.get(account));
    return amount.ok || amount.error.code === 'INVALID_INPUT' ? amount : ok(MONEY_ZERO);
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
  const partsOf = (rows: readonly PlanRow[]): PlannedParts => {
    const partOf = (fixed: boolean): Money | undefined =>
      shownTotal(summed(accountsIn(rows).filter((row) => row.fixed === fixed).map(amountOf)));
    return { fixed: partOf(true), variable: partOf(false) };
  };
  const revenue = totalOf(plan.revenue);
  const expense = totalOf(plan.expense);
  const netIncome = summed([revenue, expense.ok ? ok(negateMoney(expense.value)) : expense]);
  return {
    revenue: shownTotal(revenue),
    expense: shownTotal(expense),
    netIncome: shownTotal(netIncome),
    groups,
    parts: { revenue: partsOf(plan.revenue), expense: partsOf(plan.expense) },
  };
}

export function checkedAmounts(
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
      return err(domainError('INVALID_AMOUNT', `The budget of Account ${account} is not a whole number of 0 or more.`));
    }
  }
  return ok(amounts);
}

export function checkedTotals(chart: Chart, month: DayRange, budgets: readonly Budget[]): Result<void, DomainError> {
  const open = budgetableTypes(chart, month);
  for (const accountType of BUDGETED_TYPES) {
    const section = budgets.filter(({ account }) => open.get(account) === accountType);
    if (!sumMoney(section.map(({ amount }) => amount)).ok) {
      return err(PAST_THE_LIMIT);
    }
  }
  return ok(undefined);
}

const aboveZero = (amounts: readonly Budget[]): readonly Budget[] => amounts.filter(({ amount }) => amount > 0);

export function mergedBudgets(held: readonly Budget[], changes: readonly Budget[]): readonly Budget[] {
  const named = new Set(changes.map(({ account }) => account));
  return [...held.filter(({ account }) => !named.has(account)), ...aboveZero(changes)];
}

export function checkedBudgets(
  chart: Chart,
  month: DayRange,
  amounts: readonly Budget[],
): Result<readonly Budget[], DomainError> {
  const checked = checkedAmounts(chart, month, amounts);
  if (!checked.ok) {
    return checked;
  }
  const totals = checkedTotals(chart, month, amounts);
  return totals.ok ? ok(aboveZero(amounts)) : totals;
}
