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
  amountsChanged,
  budgetPlan,
  planAccounts,
  checkedBudgets,
  compareBudgets,
  differenceOf,
  percentageOf,
  plannedTotals,
  amountTextsOf,
  hasBudgets,
  monthsWithoutBudget,
  unbudgetedMonths,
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
  fixed: false,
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

const inMonth = (month: string, budgets: ReturnType<typeof budget>[]) =>
  budgets.map((held) => ({ ...held, month }));

function reported(budgets: ReturnType<typeof budget>[], sums: readonly [Account, number, number][] = []) {
  const statement = incomeStatement(CHART, JUNE, sumsOf(sums));
  const compared = compareBudgets(CHART, valueOf(statement), inMonth('2026-06', budgets));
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
      fixed: { budget: 0, actual: 0 },
      variable: { budget: 430, actual: 410 },
      rows: [
        {
          kind: 'group',
          group: LIVING,
          name: 'Living',
          collapsed: true,
          budget: 430,
          actual: 410,
          accounts: [
            { kind: 'account', account: FOOD.id, name: 'Food', fixed: false, budget: 350, actual: 310 },
            { kind: 'account', account: BUS.id, name: 'Bus', fixed: false, budget: 80, actual: 100 },
          ],
        },
      ],
    });
    expect(report.revenue.budget).toBe(3000);
    expect(report.netIncome).toEqual({ budget: 2570, actual: 2790 });
  });

  const RENTED = account(9, 'expense', 'Rented', { fixed: true });
  const PAY = account(10, 'revenue', 'Pay', { fixed: true });
  const MIXED: Chart = { accounts: [{ ...FOOD, fixed: true }, BUS, RENTED, SALARY, PAY], groups: [GROUP] };

  it('splits each section into its fixed and variable parts, in Budget and in actual, inside and outside a group', () => {
    const budgets = [FOOD, BUS, RENTED, SALARY, PAY].map((held, index) => budget(held, (index + 1) * 100));
    const sums = sumsOf([[FOOD, 10, 0], [BUS, 20, 0], [RENTED, 0, 50], [SALARY, 0, 700], [PAY, 0, 900]]);
    const statement = valueOf(incomeStatement(MIXED, JUNE, sums));

    const report = valueOf(compareBudgets(MIXED, statement, inMonth('2026-06', budgets)));

    expect(report.expense).toMatchObject({
      budget: 600,
      actual: -20,
      fixed: { budget: 400, actual: -40 },
      variable: { budget: 200, actual: 20 },
    });
    expect(report.revenue).toMatchObject({
      fixed: { budget: 500, actual: 900 },
      variable: { budget: 400, actual: 700 },
      rows: [{ account: SALARY.id, fixed: false }, { account: PAY.id, fixed: true }],
    });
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

    expect(compareBudgets(chart, statement, inMonth('2026-06', accounts.map((held) => budget(held, HUGE))))).toMatchObject({
      ok: false,
      error: { code: 'INVALID_AMOUNT' },
    });
  });
});

describe('compareBudgets over several months', () => {
  const OCTOBER_TO_DECEMBER = { from: '2025-10-01', to: '2025-12-31' };
  const singleDay = { ...account(1, 'expense', 'Food'), activeFrom: '2025-11-30', activeUntil: '2025-11-30' };
  const ended = { ...singleDay, activeFrom: '2025-01-01', activeUntil: '2025-11-15' };

  const comparedFor = (held: Account) => {
    const chart = { accounts: [held], groups: [] };
    const statement = valueOf(incomeStatement(chart, OCTOBER_TO_DECEMBER, []));
    const budgets = ['2025-10', '2025-11', '2025-12'].map((month) => ({ ...budget(held, 100), month }));
    return valueOf(compareBudgets(chart, statement, budgets));
  };

  it.each([
    ['ended on 15 November', ended, 200],
    ['active on one day of November alone', singleDay, 100],
  ])('sums only the months the Active period overlaps of an Account %s', (_, held, expected) => {
    expect(comparedFor(held).expense).toMatchObject({ budget: expected, rows: [{ budget: expected }] });
  });

  it('leaves out an amount naming an Account the chart does not hold', () => {
    const statement = valueOf(incomeStatement({ accounts: [], groups: [] }, OCTOBER_TO_DECEMBER, []));
    const orphaned = [{ ...budget(ended, 100), month: '2025-10' }];

    expect(valueOf(compareBudgets({ accounts: [], groups: [] }, statement, orphaned)).expense).toEqual({
      budget: 0,
      actual: 0,
      fixed: { budget: 0, actual: 0 },
      variable: { budget: 0, actual: 0 },
      rows: [],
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
    const plan = budgetPlan(CHART, JUNE, [budget(FOOD, 350), budget(ENDED, 700)], null);

    expect(plan).toEqual({
        hasLastMonth: false,
        revenue: [{ kind: 'account', account: SALARY.id, name: 'Salary', fixed: false, budget: 0, lastBudget: 0, lastActual: 0 }],
        expense: [
          {
            kind: 'group',
            group: LIVING,
            name: 'Living',
            accounts: [
              { kind: 'account', account: FOOD.id, name: 'Food', fixed: false, budget: 350, lastBudget: 0, lastActual: 0 },
              { kind: 'account', account: BUS.id, name: 'Bus', fixed: false, budget: 0, lastBudget: 0, lastActual: 0 },
            ],
          },
        ],
    });
  });

  it('says which Accounts are fixed, grouped or not', () => {
    const chart = { accounts: [{ ...SALARY, fixed: true }, { ...FOOD, fixed: true }, BUS], groups: [GROUP] };

    expect(budgetPlan(chart, JUNE, [], null)).toMatchObject({
      revenue: [{ fixed: true }],
      expense: [{ accounts: [{ fixed: true }, { fixed: false }] }],
    });
  });

  it('leaves out a group none of whose Accounts is active in the month', () => {
    const chart = { accounts: [{ ...FOOD, activeUntil: '2026-05-31' }], groups: [GROUP] };

    expect(budgetPlan(chart, JUNE, [], null)).toEqual({ revenue: [], expense: [], hasLastMonth: false });
  });

  const MAY = { from: '2026-05-01', to: '2026-05-31' };

  const planAfterMay = (budgets: ReturnType<typeof budget>[], sums: readonly [Account, number, number][] = []) =>
    budgetPlan(CHART, JUNE, [], {
      range: MAY,
      budgets,
      statement: valueOf(incomeStatement(CHART, MAY, sumsOf(sums))),
    });

  it('carries last month budget and actual of each Account', () => {
    const plan = planAfterMay(
      [budget(FOOD, 100), budget(SALARY, 900)],
      [[FOOD, 40, 0], [BUS, 0, 15], [SALARY, 0, 3400]],
    );

    expect(plan.hasLastMonth).toBe(true);
    expect(plan.revenue).toMatchObject([{ lastBudget: 900, lastActual: 3400, budget: 0 }]);
    expect(plan.expense).toMatchObject([
      { accounts: [{ lastBudget: 100, lastActual: 40 }, { lastBudget: 0, lastActual: -15 }] },
    ]);
  });

  it('brings in no Account that is not active this month', () => {
    const plan = planAfterMay([budget(ENDED, 700)], [[ENDED, 60, 0], [FOOD, 5, 0]]);

    expect(planAccounts(plan).map(({ account }) => account)).toEqual([FOOD.id, BUS.id, SALARY.id]);
  });

  it('gives an Account that was not active last month a budget of 0 for it', () => {
    const started = { ...FOOD, activeFrom: '2026-06-01' };
    const chart = { accounts: [started], groups: [GROUP] };
    const statement = valueOf(incomeStatement(chart, MAY, []));
    const plan = budgetPlan(chart, JUNE, [], { range: MAY, budgets: [budget(started, 80)], statement });

    expect(plan.expense).toMatchObject([{ accounts: [{ lastBudget: 0, lastActual: 0 }] }]);
  });
});

describe('amountTextsOf', () => {
  const MAY = { from: '2026-05-01', to: '2026-05-31' };
  const plan = () =>
    budgetPlan(CHART, JUNE, [budget(FOOD, 350)], {
      range: MAY,
      budgets: [budget(BUS, 80), budget(SALARY, 900)],
      statement: valueOf(incomeStatement(CHART, MAY, [])),
    });

  it('writes the budget of every Account as it is typed, 0 left empty', () => {
    expect(amountTextsOf(plan(), 'budget')).toEqual(new Map([[FOOD.id, '350'], [BUS.id, ''], [SALARY.id, '']]));
  });

  it('writes last month budget of every Account, replacing what the month holds', () => {
    expect(amountTextsOf(plan(), 'lastBudget')).toEqual(new Map([[FOOD.id, ''], [BUS.id, '80'], [SALARY.id, '900']]));
  });
});

describe('plannedTotals', () => {
  const plan = () => budgetPlan(CHART, JUNE, [], null);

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
      parts: { revenue: { fixed: 0, variable: 5000 }, expense: { fixed: 0, variable: 7000 } },
    });
  });

  it('counts an empty or refused amount as nothing', () => {
    const totals = plannedTotals(plan(), new Map([[FOOD.id, ''], [BUS.id, 'abc']]));

    expect(totals.expense).toBe(0);
  });

  it('counts a valid expression as the amount it comes to', () => {
    const totals = plannedTotals(plan(), new Map([[SALARY.id, '3000+2000'], [FOOD.id, '400*10'], [BUS.id, '1000+500*2']]));

    expect(totals).toMatchObject({ revenue: 5000, expense: 6000, netIncome: -1000, groups: new Map([[LIVING, 6000]]) });
  });

  it.each(['1200+', '100-500', '1/0', '1 200+1'])('counts the invalid expression %j as nothing', (text) => {
    const totals = plannedTotals(plan(), new Map([[FOOD.id, text], [BUS.id, '1+1']]));

    expect(totals.expense).toBe(2);
  });

  const HUGE = String(Number.MAX_SAFE_INTEGER);

  it.each([
    ['an expression takes the sum past the limit', HUGE, '0+1'],
    ['one expression comes to more than the limit', `${HUGE}+1`, ''],
  ])('has no total when %s', (_, food, bus) => {
    const totals = plannedTotals(plan(), new Map([[FOOD.id, food], [BUS.id, bus]]));

    expect(totals).toMatchObject({ revenue: 0, expense: undefined, netIncome: undefined });
  });

  it('has no total, rather than 0, for a section and group whose amounts add up past the limit', () => {
    const totals = plannedTotals(plan(), new Map([[FOOD.id, HUGE], [BUS.id, '1'], [SALARY.id, '5']]));

    expect(totals).toMatchObject({ revenue: 5, expense: undefined, netIncome: undefined, groups: new Map([[LIVING, undefined]]) });
  });

  it('has no total for one amount that is itself past the limit', () => {
    const totals = plannedTotals(plan(), new Map([[SALARY.id, '99999999999999999999']]));

    expect(totals).toMatchObject({ revenue: undefined, expense: 0, netIncome: undefined });
  });
});

describe('plannedTotals of the fixed and the variable part', () => {
  const RENT = account(8, 'expense', 'Rent', { fixed: true });
  const LEASE = account(9, 'expense', 'Lease', { fixed: true, groupId: LIVING, position: 2 });
  const RETAINER = account(10, 'revenue', 'Retainer', { fixed: true });
  const chart = { accounts: [SALARY, RETAINER, RENT, FOOD, LEASE], groups: [GROUP] };
  const totalsOf = (typed: readonly [Account, string][]) =>
    plannedTotals(budgetPlan(chart, JUNE, [], null), new Map(typed.map(([named, text]) => [named.id, text])));

  it('sums the fixed and the variable Accounts of each section apart, grouped or not', () => {
    const totals = totalsOf([[SALARY, '900'], [RETAINER, '8000'], [RENT, '5000'], [LEASE, '30+20'], [FOOD, '700']]);

    expect(totals.parts).toEqual({
      revenue: { fixed: 8000, variable: 900 },
      expense: { fixed: 5050, variable: 700 },
    });
  });

  const HUGE = String(Number.MAX_SAFE_INTEGER);

  it('has no fixed part, as no total, when its amounts add up past the limit, the variable part kept', () => {
    const totals = totalsOf([[RENT, HUGE], [LEASE, HUGE], [FOOD, '5']]);

    expect(totals.expense).toBeUndefined();
    expect(totals.parts.expense).toEqual({ fixed: undefined, variable: 5 });
    expect(totals.parts.revenue).toEqual({ fixed: 0, variable: 0 });
  });

  it('keeps both parts when only the two together are past the limit', () => {
    const totals = totalsOf([[RENT, HUGE], [FOOD, '5']]);

    expect(totals.expense).toBeUndefined();
    expect(totals.parts.expense).toEqual({ fixed: Number.MAX_SAFE_INTEGER, variable: 5 });
  });

  it('has no variable part when its amounts add up past the limit, the fixed part kept', () => {
    const totals = totalsOf([[SALARY, `${HUGE}+1`], [RETAINER, '3']]);

    expect(totals.parts.revenue).toEqual({ fixed: 3, variable: undefined });
  });
});

describe('amountOfText', () => {
  it.each([
    ['', 0],
    ['0', 0],
    ['007', 7],
    ['350000', 350000],
    ['1200+350', 1550],
    ['500-500', 0],
  ])('reads %j as %i', (text, expected) => {
    expect(amountOfText(text)).toEqual({ ok: true, value: expected });
  });

  it.each(['-1', '1.5', 'abc', '1,000', ' 1', '1e3', '99999999999999999999', '1200+', '100-500', '9007199254740991+1'])('refuses %j', (text) => {
    expect(amountOfText(text)).toEqual(err(domainError('INVALID_AMOUNT', 'A budget is a whole number of 0 or more.')));
  });
});

describe('amountsChanged', () => {
  const SAVED = new Map([[FOOD.id, '1000']]);
  const changed = (food: string, bus = ''): boolean =>
    amountsChanged(
      SAVED,
      new Map([
        [FOOD.id, food],
        [BUS.id, bus],
      ]),
    );

  it.each([
    ['the saved amounts', '1000', ''],
    ['the saved amount written with a leading zero', '01000', ''],
    ['0 typed where nothing was saved', '1000', '0'],
    ['an expression equal to the saved amount', '400+600', ''],
    ['an expression of 0 where nothing was saved', '1000', '5-5'],
  ])('is false for %s', (_, food, bus) => {
    expect(changed(food, bus)).toBe(false);
  });

  it.each([
    ['another amount', '4000', ''],
    ['a cleared amount', '', ''],
    ['an amount where nothing was saved', '1000', '5'],
    ['a text that is no amount', '1000', 'abc'],
  ])('is true for %s', (_, food, bus) => {
    expect(changed(food, bus)).toBe(true);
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
      err(domainError('INVALID_AMOUNT', `The budget of Account ${FOOD.id} is not a whole number of 0 or more.`)),
    );
  });
});

describe('hasBudgets', () => {
  it.each([
    ['revenue', true],
    ['expense', true],
    ['asset', false],
    ['liability', false],
    ['equity', false],
  ] as const)('says whether a %s Account has budgets', (accountType, expected) => {
    expect(hasBudgets(accountType)).toBe(expected);
  });
});

describe('monthsWithoutBudget', () => {
  const MAY_TO_JULY = { from: '2026-05', to: '2026-07' };
  const held = (month: string, named: Account, amount: number) => ({ month, ...budget(named, amount) });

  it('lists in calendar order the months in which no Account has a Budget above 0', () => {
    expect(monthsWithoutBudget(CHART, MAY_TO_JULY, [held('2026-06', FOOD, 1)])).toEqual(['2026-05', '2026-07']);
    expect(monthsWithoutBudget(CHART, MAY_TO_JULY, [])).toEqual(['2026-05', '2026-06', '2026-07']);
  });

  it('takes one Budget, for revenue or for expense, as enough', () => {
    const budgets = [held('2026-05', SALARY, 1), held('2026-06', FOOD, 1), held('2026-07', BUS, 1)];

    expect(monthsWithoutBudget(CHART, MAY_TO_JULY, budgets)).toEqual([]);
  });

  it('counts for nothing a Budget of 0 or one for an Account not active in the month', () => {
    const budgets = [held('2026-05', FOOD, 0), held('2026-05', LATER, 9), held('2026-06', ENDED, 9), held('2026-07', LATER, 9)];

    expect(monthsWithoutBudget(CHART, MAY_TO_JULY, budgets)).toEqual(['2026-05', '2026-06']);
  });
});

describe('unbudgetedMonths', () => {
  const moved = (month: string, named: Account, debit: number, credit: number) => ({
    month,
    account: named.id,
    debit: money(debit),
    credit: money(credit),
  });

  it('keeps the months in which a revenue or expense Account has an actual, in the order given', () => {
    const actuals = [moved('2026-07', SALARY, 0, 5), moved('2026-05', FOOD, 5, 0)];

    expect(unbudgetedMonths(CHART, ['2026-05', '2026-06', '2026-07'], actuals)).toEqual(['2026-05', '2026-07']);
  });

  it('leaves out a month whose debits and credits of every such Account are equal', () => {
    expect(unbudgetedMonths(CHART, ['2026-05'], [moved('2026-05', FOOD, 5, 5)])).toEqual([]);
  });

  it('keeps a month whose revenue equals its expense', () => {
    const actuals = [moved('2026-05', FOOD, 5, 0), moved('2026-05', SALARY, 0, 5)];

    expect(unbudgetedMonths(CHART, ['2026-05'], actuals)).toEqual(['2026-05']);
  });

  it('leaves out a month that moved assets alone', () => {
    expect(unbudgetedMonths(CHART, ['2026-05'], [moved('2026-05', CASH, 5, 0)])).toEqual([]);
  });
});
