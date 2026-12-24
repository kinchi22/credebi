import {
  domainError,
  err,
  type AccountGroupId,
  type AccountId,
  type DomainError,
  type Money,
  type Result,
} from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { type Account, type AccountGroup, type Chart } from '../../accounts/domain/account';
import { incomeStatement } from '../../entries/domain/income-statement';
import {
  amountOfText,
  budgetPlan,
  checkedBudgets,
  compareBudgets,
  differenceOf,
  percentageOf,
  plannedTotals,
  typedFrom,
} from './budget';

const id = (n: number): AccountId => `01920000-0000-7000-8000-00000000c0${String(n).padStart(2, '0')}` as AccountId;
const LIVING = '01920000-0000-7000-8000-00000000a001' as AccountGroupId;
const money = (amount: number): Money => amount as Money;

const account = (
  n: number,
  accountType: Account['accountType'],
  name: string,
  more: Partial<Account> = {},
): Account => ({
  id: id(n),
  accountType,
  groupId: null,
  name,
  description: null,
  position: n,
  activeFrom: '2026-01-01',
  activeUntil: null,
  ...more,
});

const CASH = account(1, 'asset', 'Cash');
const SALARY = account(2, 'revenue', 'Salary');
const FOOD = account(3, 'expense', 'Food', { groupId: LIVING, position: 0 });
const BUS = account(4, 'expense', 'Bus', { groupId: LIVING, position: 1 });
const ENDED = account(5, 'expense', 'Ended', { activeUntil: '2026-05-31' });
const LATER = account(6, 'expense', 'Later', { activeFrom: '2026-07-01' });
const GROUP: AccountGroup = {
  id: LIVING,
  accountType: 'expense',
  name: 'Living',
  description: null,
  position: 0,
  collapsed: true,
};
const CHART: Chart = { accounts: [CASH, SALARY, FOOD, BUS, ENDED, LATER], groups: [GROUP] };
const JUNE = { from: '2026-06-01', to: '2026-06-30' };

function valueOf<Value>(result: Result<Value, DomainError>): Value {
  expect(result).toMatchObject({ ok: true });
  return result.ok ? result.value : ({} as Value);
}

const budget = (n: Account, amount: number) => ({ account: n.id, amount: money(amount) });

const sumsOf = (sums: readonly [Account, number, number][]) =>
  sums.map(([named, debit, credit]) => ({ account: named.id, debit: money(debit), credit: money(credit) }));

function reported(budgets: ReturnType<typeof budget>[], sums: readonly [Account, number, number][] = []) {
  const statement = incomeStatement(CHART, JUNE, sumsOf(sums));
  const compared = compareBudgets(CHART, JUNE, valueOf(statement), budgets);
  return valueOf(compared);
}

describe('compareBudgets', () => {
  it('sets each Account budget beside its actual, with group and section sums', () => {
    const report = reported(
      [budget(FOOD, 350), budget(BUS, 80), budget(SALARY, 3000)],
      [[FOOD, 310, 0], [BUS, 100, 0], [SALARY, 0, 3200]],
    );

    expect(report.expense).toEqual({
      budget: 430,
      actual: 410,
      rows: [
        {
          kind: 'group',
          group: LIVING,
          name: 'Living',
          collapsed: true,
          budget: 430,
          actual: 410,
          accounts: [
            { kind: 'account', account: FOOD.id, name: 'Food', budget: 350, actual: 310 },
            { kind: 'account', account: BUS.id, name: 'Bus', budget: 80, actual: 100 },
          ],
        },
      ],
    });
    expect(report.revenue.budget).toBe(3000);
    expect(report.netIncome).toEqual({ budget: 2570, actual: 2790 });
  });

  it('counts an Account with no budget as 0 and plans a loss as a negative Net income', () => {
    const report = reported([budget(FOOD, 500)]);

    expect(report.expense.rows).toMatchObject([{ accounts: [{ budget: 500 }, { budget: 0 }] }]);
    expect(report.netIncome.budget).toBe(-500);
  });

  it('ignores a budget for a month the Account Active period does not overlap', () => {
    const report = reported([budget(ENDED, 700), budget(LATER, 900)]);

    expect(report.expense.budget).toBe(0);
  });

  it('ignores the budget of an Account no longer active that the statement still shows for its Entries', () => {
    const report = reported([budget(ENDED, 700)], [[ENDED, 10, 0]]);

    expect(report.expense).toMatchObject({ budget: 0, actual: 10 });
    expect(report.expense.rows).toContainEqual(expect.objectContaining({ account: ENDED.id, budget: 0 }));
  });

  const HUGE = Number.MAX_SAFE_INTEGER;
  const WAGE = account(7, 'revenue', 'Wage');
  const RENT = account(8, 'expense', 'Rent');

  it.each([
    ['one Account group', [FOOD, BUS], [GROUP]],
    ['the revenue section', [SALARY, WAGE], []],
    ['the expense section', [RENT, { ...FOOD, groupId: null }], []],
  ])('fails when the budgets of %s add up past what an amount can hold', (_case, accounts, groups) => {
    const chart = { accounts, groups };
    const statement = valueOf(incomeStatement(chart, JUNE, []));

    expect(compareBudgets(chart, JUNE, statement, accounts.map((held) => budget(held, HUGE)))).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
  });
});

describe('percentageOf', () => {
  it.each([
    [430, 410, 95],
    [80, 100, 125],
    [50000, -20000, -40],
    [1000, 4, 0],
    [1000, -4, 0],
    [40000, 23000, 58],
    [40000, -23000, -58],
    [200, 1, 1],
    [200, -1, -1],
  ])('rounds actual %i of budget %i to a whole percent', (planned, actual, expected) => {
    expect(percentageOf({ budget: money(planned), actual: money(actual) })).toBe(expected);
  });

  it('has none when the percentage is past what an amount can hold', () => {
    expect(percentageOf({ budget: money(1), actual: money(Number.MAX_SAFE_INTEGER) })).toBeNull();
  });

  it.each([0, -3000])('has none for a budget of %i', (planned) => {
    expect(percentageOf({ budget: money(planned), actual: money(9000) })).toBeNull();
  });
});

describe('differenceOf', () => {
  it.each([
    [350, 310, 40],
    [80, 100, 20],
    [-3000, 9000, 12000],
  ])('is the amount between %i and %i, with no sign', (planned, actual, expected) => {
    expect(differenceOf({ budget: money(planned), actual: money(actual) })).toEqual({ ok: true, value: expected });
  });
});

describe('budgetPlan', () => {
  it('offers the revenue and expense Accounts active in the month, grouped and in chart order, with their budgets', () => {
    const plan = valueOf(budgetPlan(CHART, JUNE, [budget(FOOD, 350), budget(ENDED, 700)], null));

    expect(plan).toEqual({
        lastMonth: null,
        revenue: [{ kind: 'account', account: SALARY.id, name: 'Salary', budget: 0, lastBudget: 0, lastActual: 0 }],
        expense: [
          {
            kind: 'group',
            group: LIVING,
            name: 'Living',
            lastActual: 0,
            accounts: [
              { kind: 'account', account: FOOD.id, name: 'Food', budget: 350, lastBudget: 0, lastActual: 0 },
              { kind: 'account', account: BUS.id, name: 'Bus', budget: 0, lastBudget: 0, lastActual: 0 },
            ],
          },
        ],
    });
  });

  it('leaves out a group none of whose Accounts is active in the month', () => {
    const chart = { accounts: [{ ...FOOD, activeUntil: '2026-05-31' }], groups: [GROUP] };

    expect(valueOf(budgetPlan(chart, JUNE, [], null))).toEqual({ revenue: [], expense: [], lastMonth: null });
  });

  const MAY = { from: '2026-05-01', to: '2026-05-31' };

  const planAfterMay = (budgets: ReturnType<typeof budget>[], sums: readonly [Account, number, number][] = []) =>
    valueOf(
      budgetPlan(CHART, JUNE, [], {
        range: MAY,
        budgets,
        statement: valueOf(incomeStatement(CHART, MAY, sumsOf(sums))),
      }),
    );

  it('carries last month budget and actual of each Account, with group and section sums of the actuals', () => {
    const plan = planAfterMay(
      [budget(FOOD, 100), budget(SALARY, 900)],
      [[FOOD, 40, 0], [BUS, 0, 15], [SALARY, 0, 3400]],
    );

    expect(plan.lastMonth).toEqual({ revenue: 3400, expense: 25 });
    expect(plan.revenue).toMatchObject([{ lastBudget: 900, lastActual: 3400, budget: 0 }]);
    expect(plan.expense).toMatchObject([
      { lastActual: 25, accounts: [{ lastBudget: 100, lastActual: 40 }, { lastBudget: 0, lastActual: -15 }] },
    ]);
  });

  it('brings in no Account that is not active this month, neither as a row nor in a total', () => {
    const plan = planAfterMay([budget(ENDED, 700)], [[ENDED, 60, 0], [FOOD, 5, 0]]);

    expect(plan.lastMonth).toEqual({ revenue: 0, expense: 5 });
    expect(plan.expense).toMatchObject([{ lastActual: 5, accounts: [{ account: FOOD.id }, { account: BUS.id }] }]);
  });

  it('gives an Account that was not active last month a budget of 0 for it', () => {
    const started = { ...FOOD, activeFrom: '2026-06-01' };
    const chart = { accounts: [started], groups: [GROUP] };
    const statement = valueOf(incomeStatement(chart, MAY, []));
    const plan = valueOf(budgetPlan(chart, JUNE, [], { range: MAY, budgets: [budget(started, 80)], statement }));

    expect(plan.expense).toMatchObject([{ accounts: [{ lastBudget: 0, lastActual: 0 }] }]);
  });

  const HUGE_AMOUNT = Number.MAX_SAFE_INTEGER;

  it.each([
    ['one Account group', LIVING],
    ['the expense section', null],
  ])('fails when last month actuals of %s brought in add up past what an amount can hold', (_case, groupId) => {
    const retired = account(9, 'expense', 'Gifts', { groupId, position: 0, activeUntil: '2026-05-31' });
    const first = { ...FOOD, groupId, position: 1 };
    const second = { ...BUS, groupId, position: 2 };
    const chart = { accounts: [retired, first, second], groups: groupId === null ? [] : [GROUP] };
    const sums = sumsOf([[retired, 0, HUGE_AMOUNT], [first, HUGE_AMOUNT, 0], [second, HUGE_AMOUNT, 0]]);
    const statement = valueOf(incomeStatement(chart, MAY, sums));

    expect(budgetPlan(chart, JUNE, [], { range: MAY, budgets: [], statement })).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
  });
});

describe('budgetPlan last month revenue', () => {
  it('fails when last month revenue brought in adds up past what an amount can hold', () => {
    const range = { from: '2026-05-01', to: '2026-05-31' };
    const huge = Number.MAX_SAFE_INTEGER;
    const retired = account(9, 'revenue', 'Gifts', { position: 0, activeUntil: '2026-05-31' });
    const first = { ...SALARY, position: 1 };
    const second = account(8, 'revenue', 'Wage', { position: 2 });
    const chart = { accounts: [retired, first, second], groups: [] };
    const statement = valueOf(
      incomeStatement(chart, range, sumsOf([[retired, huge, 0], [first, 0, huge], [second, 0, huge]])),
    );

    expect(budgetPlan(chart, JUNE, [], { range, budgets: [], statement })).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
  });
});

describe('typedFrom', () => {
  const plan = () =>
    valueOf(
      budgetPlan(CHART, JUNE, [budget(FOOD, 350)], {
        range: { from: '2026-05-01', to: '2026-05-31' },
        budgets: [budget(BUS, 80), budget(SALARY, 900)],
        statement: valueOf(incomeStatement(CHART, { from: '2026-05-01', to: '2026-05-31' }, [])),
      }),
    );

  it('writes the budget of every Account as it is typed, 0 left empty', () => {
    expect(typedFrom(plan(), 'budget')).toEqual(new Map([[FOOD.id, '350'], [BUS.id, ''], [SALARY.id, '']]));
  });

  it('writes last month budget of every Account, replacing what the month holds', () => {
    expect(typedFrom(plan(), 'lastBudget')).toEqual(new Map([[FOOD.id, ''], [BUS.id, '80'], [SALARY.id, '900']]));
  });
});

describe('plannedTotals', () => {
  const plan = () => valueOf(budgetPlan(CHART, JUNE, [], null));

  it('totals groups, sections and the planned Net income from the amounts typed', () => {
    const totals = plannedTotals(
      plan(),
      new Map([[SALARY.id, '5000'], [FOOD.id, '4000'], [BUS.id, '3000']]),
    );

    expect(totals).toEqual({
      revenue: 5000,
      expense: 7000,
      netIncome: -2000,
      groups: new Map([[LIVING, 7000]]),
    });
  });

  it('counts an empty or refused amount as nothing', () => {
    const totals = plannedTotals(plan(), new Map([[FOOD.id, ''], [BUS.id, 'abc']]));

    expect(totals.expense).toBe(0);
  });

  const HUGE = String(Number.MAX_SAFE_INTEGER);

  it('has no total, rather than 0, for a section and group whose amounts add up past the limit', () => {
    const totals = plannedTotals(plan(), new Map([[FOOD.id, HUGE], [BUS.id, '1'], [SALARY.id, '5']]));

    expect(totals).toEqual({ revenue: 5, expense: undefined, netIncome: undefined, groups: new Map([[LIVING, undefined]]) });
  });

  it('has no total for one amount that is itself past the limit', () => {
    const totals = plannedTotals(plan(), new Map([[SALARY.id, '99999999999999999999']]));

    expect(totals).toMatchObject({ revenue: undefined, expense: 0, netIncome: undefined });
  });
});

describe('amountOfText', () => {
  it.each([
    ['', 0],
    ['0', 0],
    ['007', 7],
    ['350000', 350000],
  ])('reads %j as %i', (text, expected) => {
    expect(amountOfText(text)).toEqual({ ok: true, value: expected });
  });

  it.each(['-1', '1.5', 'abc', '1,000', ' 1', '1e3', '99999999999999999999'])('refuses %j', (text) => {
    expect(amountOfText(text)).toEqual(err(domainError('INVALID_AMOUNT', 'A budget is a whole number of 0 or more.')));
  });
});

describe('checkedBudgets', () => {
  const checked = (amounts: ReturnType<typeof budget>[]) => checkedBudgets(CHART, JUNE, amounts);

  it('keeps the amounts above 0, so that a budget of 0 is stored as none', () => {
    expect(checked([budget(FOOD, 100), budget(BUS, 0), budget(SALARY, 5)])).toEqual({
      ok: true,
      value: [budget(FOOD, 100), budget(SALARY, 5)],
    });
  });

  it.each([
    ['an Account not in the Chart of accounts', [budget(account(9, 'expense', 'Gone'), 1)]],
    ['an Account of another Account type', [budget(CASH, 1)]],
    ['an Account that ended before the month', [budget(ENDED, 1)]],
    ['an Account that starts after the month', [budget(LATER, 1)]],
    ['one Account twice', [budget(FOOD, 1), budget(FOOD, 2)]],
    ['an amount below 0', [budget(FOOD, -1)]],
    ['a fraction', [budget(FOOD, 1.5)]],
    ['a 0 for an Account not active', [budget(ENDED, 0)]],
  ])('refuses a save naming %s, keeping none of it', (_case, amounts) => {
    expect(checked([budget(SALARY, 10), ...amounts]).ok).toBe(false);
  });

  const WAGE = account(7, 'revenue', 'Wage');

  it.each([
    ['expense', [budget(FOOD, Number.MAX_SAFE_INTEGER), budget(BUS, 1)]],
    ['revenue', [budget(SALARY, Number.MAX_SAFE_INTEGER), budget(WAGE, 1)]],
  ])('refuses a save whose %s total passes the Money limit', (_section, amounts) => {
    const chart = { accounts: [...CHART.accounts, WAGE], groups: CHART.groups };

    expect(checkedBudgets(chart, JUNE, amounts)).toEqual(
      err(domainError('INVALID_AMOUNT', 'The budgets of a month add up past what an amount can hold.')),
    );
  });

  it('takes a revenue and an expense total that are each at the Money limit', () => {
    const amounts = [budget(SALARY, Number.MAX_SAFE_INTEGER), budget(FOOD, Number.MAX_SAFE_INTEGER)];

    expect(checked(amounts)).toEqual({ ok: true, value: amounts });
  });

  it('says which Account it refused, or that the amount is not one', () => {
    expect(checked([budget(CASH, 1)])).toEqual(
      err(domainError('INVALID_INPUT', `Account ${CASH.id} cannot be given a budget for this month, or is named twice.`)),
    );
    expect(checked([budget(FOOD, -1)])).toEqual(
      err(domainError('INVALID_AMOUNT', 'A budget is a whole number of 0 or more.')),
    );
  });
});
