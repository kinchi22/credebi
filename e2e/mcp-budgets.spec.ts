import { randomUUID } from 'node:crypto';
import type { APIRequestContext, Page } from '@playwright/test';
import { addAccount, addGroup, BOOKS_OPEN, editAccount, showEndedAccounts, showSettings } from './accounts';
import {
  budgetPath,
  budgetTable,
  expectBudgetTable,
  withAllVariableParts,
  expectFigure,
  IN_JUNE,
  JULY,
  JUNE,
  MAY,
  NO_PERCENTAGE,
  planBudget,
} from './budget';
import { postEntries } from './entries';
import { earned, spent } from './income-statement';
import {
  accountIds,
  callTool,
  callToolResponse,
  connectBooks,
  expectInsufficientScope,
  expectToolError,
  postEntry,
  searchEntries,
  toolError,
  toolValue,
  uuidV7Like,
  type ConnectedBooks,
} from './mcp';
import { connect, expect, recordOf, test } from './oauth';
import { accountGroupIdsByName, idNamed, withSession, type AccountType } from './seeding';

const JUNE_DAYS = { from: '2026-06-01', to: '2026-06-30' };

const UNPLANNED_MONTH = '2031-02';

const LARGEST_BUDGET_TOTAL = Number.MAX_SAFE_INTEGER;

type Figures = { readonly budget: number; readonly actual: number };

type AccountRow = Figures & { readonly kind: 'account'; readonly account: string; readonly name: string };

type GroupRow = Figures & {
  readonly kind: 'group';
  readonly group: string;
  readonly name: string;
  readonly accounts: readonly AccountRow[];
};

type Section = Figures & {
  readonly fixed: Figures;
  readonly variable: Figures;
  readonly rows: readonly (AccountRow | GroupRow)[];
};

type BudgetAnswer = { readonly revenue: Section; readonly expense: Section; readonly netIncome: Figures };

type Item = { readonly account: string; readonly amount: number };

const item = (account: string, amount: number): Item => ({ account, amount });

async function budgetOf(request: APIRequestContext, token: string, month: string): Promise<BudgetAnswer> {
  return recordOf(await toolValue(request, token, 'get_budget', { month }), 'get_budget') as BudgetAnswer;
}

async function budgetsOf(
  request: APIRequestContext,
  token: string,
  month: string,
): Promise<Readonly<Record<string, number>>> {
  const { revenue, expense } = await budgetOf(request, token, month);
  return Object.fromEntries(
    [...revenue.rows, ...expense.rows]
      .flatMap((row) => (row.kind === 'account' ? [row] : row.accounts))
      .map(({ name, budget }) => [name, budget]),
  );
}

const NOTHING_BUDGETED = { Salary: 0, Food: 0, Transportation: 0, 'Other living expenses': 0 };

async function setBudgets(
  request: APIRequestContext,
  token: string,
  month: string,
  amounts: readonly Item[],
): Promise<void> {
  expect(await toolValue(request, token, 'set_budgets', { month, amounts })).toEqual({});
}

const idOf = (books: { readonly ids: ReadonlyMap<string, string> }, name: string): string =>
  idNamed(books.ids, name, 'account');

async function expectPageBudgets(
  page: Page,
  month: string,
  budgets: Readonly<Record<string, readonly [table: 'Expenses' | 'Revenue', shown: string]>>,
): Promise<void> {
  await page.goto(budgetPath(month));
  for (const [name, [table, shown]] of Object.entries(budgets)) {
    await expectFigure(budgetTable(page, table), name, 'Budget', shown);
  }
}

async function groupIdNamed(page: Page, type: AccountType, name: string): Promise<string> {
  return idNamed(await withSession(page, (api) => accountGroupIdsByName(api, type)), name, 'Account group');
}

const asStatementSection = ({ actual, fixed, variable, rows }: Section) => ({
  total: actual,
  fixed: fixed.actual,
  variable: variable.actual,
  rows: rows.map((row) =>
    row.kind === 'account'
      ? { kind: row.kind, account: row.account, name: row.name, total: row.actual }
      : {
          kind: row.kind,
          group: row.group,
          name: row.name,
          total: row.actual,
          accounts: row.accounts.map((member) => ({
            kind: member.kind,
            account: member.account,
            name: member.name,
            total: member.actual,
          })),
        },
  ),
});

test.describe('get_budget', () => {
  test('answers a month planned on the Budget page with its budgets, actuals and Net income, in Chart of accounts order, the actuals those of the Income statement', async ({ page, request, client }) => {
    test.slow();
    const connected = await connectBooks(page, request, client);
    const { token } = connected;
    await addGroup(page, 'Revenue', { name: 'Side work' });
    await addAccount(page, 'Revenue', { name: 'Freelance', group: 'Side work', activeFrom: BOOKS_OPEN });
    await addAccount(page, 'Expenses', { name: 'Rent', activeFrom: BOOKS_OPEN });
    const ids = await accountIds(request, token);
    const sideWork = await groupIdNamed(page, 'Revenue', 'Side work');
    const living = await groupIdNamed(page, 'Expenses', 'Living expenses');
    await postEntries(page, [
      spent('2026-05-31', 'Before', '999'),
      spent('2026-06-01', 'First', '310000'),
      spent('2026-06-30', 'Last', '100000', 'Transportation'),
      spent('2026-07-01', 'After', '888'),
      earned(IN_JUNE, 'Pay', '3200000'),
    ]);
    await planBudget(page, MAY, { Food: '1234' });
    await planBudget(page, JUNE, {
      Food: '350000',
      Transportation: '80000',
      Salary: '3000000',
      Freelance: '200000',
    });

    const answer = await budgetOf(request, token, JUNE);

    const row = (name: string, budget: number, actual: number): AccountRow => ({
      kind: 'account',
      account: idOf({ ids }, name),
      name,
      budget,
      actual,
    });
    expect(answer).toEqual({
      revenue: {
        budget: 3200000,
        actual: 3200000,
        fixed: { budget: 0, actual: 0 },
        variable: { budget: 3200000, actual: 3200000 },
        rows: [
          row('Salary', 3000000, 3200000),
          {
            kind: 'group',
            group: sideWork,
            name: 'Side work',
            budget: 200000,
            actual: 0,
            accounts: [row('Freelance', 200000, 0)],
          },
        ],
      },
      expense: {
        budget: 430000,
        actual: 410000,
        fixed: { budget: 0, actual: 0 },
        variable: { budget: 430000, actual: 410000 },
        rows: [
          {
            kind: 'group',
            group: living,
            name: 'Living expenses',
            budget: 430000,
            actual: 410000,
            accounts: [
              row('Food', 350000, 310000),
              row('Transportation', 80000, 100000),
              row('Other living expenses', 0, 0),
            ],
          },
          row('Rent', 0, 0),
        ],
      },
      netIncome: { budget: 2770000, actual: 2790000 },
    });
    const statement = await toolValue(request, token, 'get_income_statement', JUNE_DAYS);
    expect(statement).toEqual({
      revenue: asStatementSection(answer.revenue),
      expense: asStatementSection(answer.expense),
      netIncome: answer.netIncome.actual,
    });
    await page.goto(budgetPath(JUNE));
    await expectBudgetTable(page, 'Summary', withAllVariableParts([
      ['Total revenue', '3,200,000', '3,200,000', '0', '100%'],
      ['Total expenses', '430,000', '410,000', '20,000', '95%'],
      ['Net income', '2,770,000', '2,790,000', '20,000', '101%'],
    ]));
    await expectBudgetTable(page, 'Expenses', [
      ['Living expenses', '430,000', '410,000', '20,000', '95%'],
      ['Food', '350,000', '310,000', '40,000', '89%'],
      ['Transportation', '80,000', '100,000', '20,000', '125%'],
      ['Other living expenses', '0', '0', '0', NO_PERCENTAGE],
      ['Rent', '0', '0', '0', NO_PERCENTAGE],
    ]);
    await expectBudgetTable(page, 'Revenue', [
      ['Salary', '3,000,000', '3,200,000', '200,000', '107%'],
      ['Side work', '200,000', '0', '200,000', '0%'],
      ['Freelance', '200,000', '0', '200,000', '0%'],
    ]);
  });

  test('answers a month nothing was planned for with budgets of 0', async ({ page, request, client }) => {
    const { token } = await connectBooks(page, request, client);

    const answer = await budgetOf(request, token, UNPLANNED_MONTH);

    expect(answer).toMatchObject({
      revenue: { budget: 0, actual: 0 },
      expense: { budget: 0, actual: 0 },
      netIncome: { budget: 0, actual: 0 },
    });
    expect(await budgetsOf(request, token, UNPLANNED_MONTH)).toEqual(NOTHING_BUDGETED);
  });

  for (const [what, args] of [
    ['a missing month', {}],
    ['a month past December', { month: '2026-13' }],
    ['a month of one digit', { month: '2026-6' }],
    ['a month in words', { month: 'June' }],
  ] as const) {
    test(`refuses ${what} with INVALID_INPUT`, async ({ page, request, client }) => {
      const { token } = await connectBooks(page, request, client);

      await toolError(request, token, 'get_budget', args, 'INVALID_INPUT');
    });
  }
});

test.describe('set_budgets', () => {
  test('sets the Budgets it names, as the Budget page then shows them, keeping other Accounts and months, with 0 clearing one and a repeat changing nothing', async ({ page, request, client }) => {
    test.slow();
    const books = await connectBooks(page, request, client);
    const { token, food } = books;
    const salary = idOf(books, 'Salary');
    const transport = idOf(books, 'Transportation');
    const other = idOf(books, 'Other living expenses');
    await planBudget(page, MAY, { Food: '100' });
    await planBudget(page, JUNE, { Food: '500', Transportation: '80', Salary: '1000' });
    const amounts = [item(food, 700), item(salary, 2000), item(other, 30)];

    await setBudgets(request, token, JUNE, amounts);

    const june = { Salary: 2000, Food: 700, Transportation: 80, 'Other living expenses': 30 };
    expect(await budgetsOf(request, token, JUNE)).toEqual(june);
    expect(await budgetsOf(request, token, MAY)).toEqual({ ...NOTHING_BUDGETED, Food: 100 });
    expect(await budgetsOf(request, token, JULY)).toEqual(NOTHING_BUDGETED);
    await expectPageBudgets(page, JUNE, {
      Salary: ['Revenue', '2,000'],
      Food: ['Expenses', '700'],
      Transportation: ['Expenses', '80'],
      'Other living expenses': ['Expenses', '30'],
    });
    await expectPageBudgets(page, MAY, { Food: ['Expenses', '100'], Salary: ['Revenue', '0'] });

    await setBudgets(request, token, JUNE, amounts);
    expect(await budgetsOf(request, token, JUNE)).toEqual(june);

    await setBudgets(request, token, JUNE, [item(transport, 0)]);
    await setBudgets(request, token, JUNE, [item(transport, 0)]);
    expect(await budgetsOf(request, token, JUNE)).toEqual({ ...june, Transportation: 0 });
    await expectPageBudgets(page, JUNE, {
      Food: ['Expenses', '700'],
      Transportation: ['Expenses', '0'],
    });
  });

  test('changes no Entry, balance or report', async ({ page, request, client }) => {
    const books = await connectBooks(page, request, client);
    const { token, food, lines } = books;
    const memo = `Lunch ${randomUUID()}`;
    await postEntry(request, token, { entryDate: IN_JUNE, memo, lines });
    const read = async () => [
      await searchEntries(request, token, {}),
      await toolValue(request, token, 'get_assets_and_liabilities', { date: JUNE_DAYS.to }),
      await toolValue(request, token, 'get_income_statement', JUNE_DAYS),
    ];
    const before = await read();

    await setBudgets(request, token, JUNE, [item(food, 700), item(idOf(books, 'Salary'), 2000)]);

    expect(await budgetsOf(request, token, JUNE)).toMatchObject({ Food: 700, Salary: 2000 });
    expect(await read()).toEqual(before);
  });

  test.describe('refuses the whole call, leaving the month as it was', () => {
    async function connectPlanned(
      page: Page,
      request: APIRequestContext,
      client: Parameters<typeof connectBooks>[2],
    ): Promise<ConnectedBooks> {
      const books = await connectBooks(page, request, client);
      await addAccount(page, 'Expenses', { name: 'Ended before', activeFrom: BOOKS_OPEN, activeUntil: '2026-05-31' });
      await addAccount(page, 'Expenses', { name: 'Starts after', activeFrom: '2026-07-01' });
      await planBudget(page, JUNE, { Food: '500', Salary: '1000' });
      return { ...books, ids: await accountIds(request, books.token) };
    }

    async function expectUnchanged(page: Page, request: APIRequestContext, token: string): Promise<void> {
      expect(await budgetsOf(request, token, JUNE)).toEqual({ ...NOTHING_BUDGETED, Food: 500, Salary: 1000 });
      await expectPageBudgets(page, JUNE, {
        Food: ['Expenses', '500'],
        Transportation: ['Expenses', '0'],
        Salary: ['Revenue', '1,000'],
      });
    }

    const refuses = (
      what: string,
      code: 'INVALID_INPUT' | 'INVALID_AMOUNT',
      args: (books: ConnectedBooks, valid: Item) => Readonly<Record<string, unknown>>,
    ): void => {
      test(`${what} with ${code}`, async ({ page, request, client }) => {
        test.slow();
        const books = await connectPlanned(page, request, client);

        await toolError(request, books.token, 'set_budgets', args(books, item(books.food, 999)), code);

        await expectUnchanged(page, request, books.token);
      });
    };

    const beside = (invalid: (books: ConnectedBooks) => readonly unknown[]) =>
      (books: ConnectedBooks, valid: Item) => ({ month: JUNE, amounts: [valid, ...invalid(books)] });

    refuses('an unknown Account', 'INVALID_INPUT', beside(() => [item(uuidV7Like(), 1)]));
    refuses('an Account that is neither revenue nor expense', 'INVALID_INPUT', beside((books) => [item(books.cash, 1)]));
    refuses(
      'an Account whose Active period ended before the month',
      'INVALID_INPUT',
      beside((books) => [item(idOf(books, 'Ended before'), 1)]),
    );
    refuses(
      'an Account whose Active period starts after the month',
      'INVALID_INPUT',
      beside((books) => [item(idOf(books, 'Starts after'), 1)]),
    );
    refuses('an Account named twice', 'INVALID_INPUT', beside((books) => {
      const transport = idOf(books, 'Transportation');
      return [item(transport, 1), item(transport, 2)];
    }));
    refuses(
      'an amount that is not a whole number',
      'INVALID_INPUT',
      beside((books) => [item(idOf(books, 'Transportation'), 1.5)]),
    );
    refuses(
      'a negative amount',
      'INVALID_AMOUNT',
      beside((books) => [item(idOf(books, 'Transportation'), -1)]),
    );
    refuses('empty amounts', 'INVALID_INPUT', () => ({ month: JUNE, amounts: [] }));
    refuses('a missing month', 'INVALID_INPUT', (_books, valid) => ({ amounts: [valid] }));
    refuses('a month past December', 'INVALID_INPUT', (_books, valid) => ({ month: '2026-13', amounts: [valid] }));
    refuses('a month in words', 'INVALID_INPUT', (_books, valid) => ({ month: 'June', amounts: [valid] }));

    test('another User\'s Account with INVALID_INPUT, as if it did not exist', async ({ page, browser, request, client }) => {
      test.slow();
      const books = await connectPlanned(page, request, client);
      const context = await browser.newContext();
      try {
        const theirs = await connectBooks(await context.newPage(), request, client);
        const unknown = uuidV7Like();
        const call = (account: string) =>
          callTool(request, books.token, 'set_budgets', {
            month: JUNE,
            amounts: [item(books.food, 999), item(account, 1)],
          });

        const asTheirs = await call(theirs.food);
        const asUnknown = await call(unknown);

        expectToolError(asTheirs, 'INVALID_INPUT');
        expect(asTheirs.text.replace(theirs.food, unknown)).toBe(asUnknown.text);
        await expectUnchanged(page, request, books.token);
        expect(await budgetsOf(request, theirs.token, JUNE)).toEqual(NOTHING_BUDGETED);
      } finally {
        await context.close();
      }
    });
  });

  test.describe('refuses with INVALID_AMOUNT a change after which a month\'s Budgets add up past what an amount can hold, counting the Accounts it does not name', () => {
    for (const [section, held, added, valid, isNewAccount] of [
      ['expense', 'Food', 'Transportation', 'Salary', false],
      ['revenue', 'Salary', 'Bonus', 'Food', true],
    ] as const) {
      test(`on the ${section} side`, async ({ page, request, client }) => {
        const books = await connectBooks(page, request, client);
        const { token } = books;
        if (isNewAccount) await addAccount(page, 'Revenue', { name: added, activeFrom: BOOKS_OPEN });
        const ids = await accountIds(request, token);
        const id = (name: string) => idOf({ ids }, name);
        await setBudgets(request, token, JUNE, [item(id(held), LARGEST_BUDGET_TOTAL - 10)]);
        const before = await budgetsOf(request, token, JUNE);

        await toolError(
          request,
          token,
          'set_budgets',
          { month: JUNE, amounts: [item(id(valid), 5), item(id(added), 11)] },
          'INVALID_AMOUNT',
        );
        expect(await budgetsOf(request, token, JUNE)).toEqual(before);

        await setBudgets(request, token, JUNE, [item(id(added), 10)]);
        expect(await budgetsOf(request, token, JUNE)).toMatchObject({
          [held]: LARGEST_BUDGET_TOTAL - 10,
          [added]: 10,
        });
      });
    }
  });

  test('keeps an amount an Account\'s shortened Active period hides while another Account is set, and shows it again once the period is widened', async ({ page, request, client }) => {
    test.slow();
    const books = await connectBooks(page, request, client);
    const { token, food } = books;
    await addAccount(page, 'Expenses', { name: 'Pet care', activeFrom: BOOKS_OPEN });
    await planBudget(page, JUNE, { 'Pet care': '700', Food: '100' });
    await showSettings(page);
    await editAccount(page, 'Expenses', 'Pet care', { activeUntil: '2026-05-31' });

    await setBudgets(request, token, JUNE, [item(food, 200)]);

    expect(await budgetsOf(request, token, JUNE)).toEqual({ ...NOTHING_BUDGETED, Food: 200 });
    expect(await budgetOf(request, token, JUNE)).toMatchObject({ expense: { budget: 200 } });

    await showSettings(page);
    await showEndedAccounts(page).check();
    await editAccount(page, 'Expenses', 'Pet care', { activeUntil: '2026-06-30' });

    expect(await budgetsOf(request, token, JUNE)).toEqual({ ...NOTHING_BUDGETED, Food: 200, 'Pet care': 700 });
    await expectPageBudgets(page, JUNE, { 'Pet care': ['Expenses', '700'], Food: ['Expenses', '200'] });
  });

  test('keeps both of two calls made at once that name different Accounts of one month', async ({ page, request, client }) => {
    test.slow();
    const books = await connectBooks(page, request, client);
    const { token, food } = books;
    const transport = idOf(books, 'Transportation');
    const salary = idOf(books, 'Salary');
    const months = Array.from({ length: 10 }, (_, index) => `2027-${String(index + 1).padStart(2, '0')}`);

    for (const month of months) {
      await Promise.all([
        setBudgets(request, token, month, [item(food, 100)]),
        setBudgets(request, token, month, [item(transport, 200)]),
      ]);
      await Promise.all([
        setBudgets(request, token, month, [item(food, 300)]),
        setBudgets(request, token, month, [item(salary, 400)]),
      ]);

      expect(await budgetsOf(request, token, month), month).toEqual({
        ...NOTHING_BUDGETED,
        Food: 300,
        Transportation: 200,
        Salary: 400,
      });
    }
  });
});

test.describe('the scopes of the Budget tools', () => {
  test('answers 403 insufficient_scope to set_budgets for a Connection of read alone, changing nothing', async ({ page, request, client }) => {
    const { token, food } = await connectBooks(page, request, client);
    const reader = await connect(page, request, client, { scopes: ['read'] });

    await expectInsufficientScope(
      await callToolResponse(request, reader.tokens.accessToken, 'set_budgets', {
        month: JUNE,
        amounts: [item(food, 700)],
      }),
    );

    expect(await budgetsOf(request, token, JUNE)).toEqual(NOTHING_BUDGETED);
  });

  test('answers 403 insufficient_scope to get_budget for a Connection of write alone', async ({ page, request, client }) => {
    await connectBooks(page, request, client);
    const writer = await connect(page, request, client, { scopes: ['write'] });

    await expectInsufficientScope(
      await callToolResponse(request, writer.tokens.accessToken, 'get_budget', { month: JUNE }),
    );
  });

  test('lets a Connection of read alone read a month', async ({ page, request, client }) => {
    await connectBooks(page, request, client);
    await planBudget(page, JUNE, { Food: '700' });
    const reader = await connect(page, request, client, { scopes: ['read'] });

    expect(await budgetsOf(request, reader.tokens.accessToken, JUNE)).toEqual({ ...NOTHING_BUDGETED, Food: 700 });
  });

  test('lets a Connection of write alone set a Budget', async ({ page, request, client }) => {
    const { food } = await connectBooks(page, request, client);
    const writer = await connect(page, request, client, { scopes: ['write'] });

    await setBudgets(request, writer.tokens.accessToken, JUNE, [item(food, 700)]);

    await expectPageBudgets(page, JUNE, { Food: ['Expenses', '700'] });
  });
});

test('neither reads nor changes another User\'s Budgets through a Connection', async ({ page, browser, request, client }) => {
  test.slow();
  const owner = await connectBooks(page, request, client);
  const context = await browser.newContext();
  try {
    const other = await connectBooks(await context.newPage(), request, client);
    await setBudgets(request, owner.token, JUNE, [item(owner.food, 500)]);

    expect(await budgetsOf(request, other.token, JUNE)).toEqual(NOTHING_BUDGETED);
    await toolError(
      request,
      other.token,
      'set_budgets',
      { month: JUNE, amounts: [item(owner.food, 1)] },
      'INVALID_INPUT',
    );
    await setBudgets(request, other.token, JUNE, [item(other.food, 7)]);

    expect(await budgetsOf(request, owner.token, JUNE)).toEqual({ ...NOTHING_BUDGETED, Food: 500 });
    expect(await budgetsOf(request, other.token, JUNE)).toEqual({ ...NOTHING_BUDGETED, Food: 7 });
    await expectPageBudgets(page, JUNE, { Food: ['Expenses', '500'] });
  } finally {
    await context.close();
  }
});
