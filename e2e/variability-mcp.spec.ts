import { budgetPath, budgetTable, expectFigures, IN_JUNE, JUNE, planBudget } from './budget';
import { added, memoOf, postEntries } from './entries';
import { earned, spent, statementTable } from './income-statement';
import { listAccounts, toolValue } from './mcp';
import { connect, expect, recordOf, test } from './oauth';
import { INCOME_STATEMENT_PATH, rangePath } from './routes';
import { accountsOf } from './seeding';
import { expectParts, signInWithFixedAccounts } from './variability';

const JUNE_DAYS = { from: '2026-06-01', to: '2026-06-30' };

test('says in list_accounts whether each revenue and expense Account is fixed, and nothing on any other', async ({ page, request, client }) => {
  await signInWithFixedAccounts(page);
  const { tokens } = await connect(page, request, client, { scopes: ['read'] });

  const accounts = accountsOf(await listAccounts(request, tokens.accessToken));

  const marked = accounts.filter(({ accountType }) => accountType === 'revenue' || accountType === 'expense');
  expect(Object.fromEntries(marked.map(({ name, fixed }) => [name, fixed]))).toEqual({
    Salary: false,
    Retainer: true,
    Food: false,
    Transportation: false,
    'Other living expenses': false,
    Rent: true,
  });
  const others = accounts.filter(({ accountType }) => accountType !== 'revenue' && accountType !== 'expense');
  expect(others.length).toBeGreaterThan(0);
  for (const account of others) expect(account, account.name).not.toHaveProperty('fixed');
});

test('answers the fixed and variable parts of the Income statement and of the Budget as the pages show them', async ({ page, request, client }) => {
  test.slow();
  await signInWithFixedAccounts(page);
  await postEntries(page, [
    spent(IN_JUNE, memoOf('Rent'), '1500', added('Rent')),
    spent(IN_JUNE, memoOf('Food'), '500'),
    earned(IN_JUNE, memoOf('Retainer'), '4000', added('Retainer')),
    earned(IN_JUNE, memoOf('Pay'), '1000'),
  ]);
  await planBudget(page, JUNE, { Rent: '1600', Food: '400', Retainer: '4000', Salary: '2000' });
  const { tokens } = await connect(page, request, client, { scopes: ['read'] });
  const token = tokens.accessToken;

  const statement = await toolValue(request, token, 'get_income_statement', JUNE_DAYS);
  const budget = await toolValue(request, token, 'get_budget', { month: '2026-06' });

  expect(recordOf(statement, 'get_income_statement')).toMatchObject({
    revenue: { total: 5000, fixed: 4000, variable: 1000 },
    expense: { total: 2000, fixed: 1500, variable: 500 },
  });
  expect(recordOf(budget, 'get_budget')).toMatchObject({
    revenue: { fixed: { budget: 4000, actual: 4000 }, variable: { budget: 2000, actual: 1000 } },
    expense: { fixed: { budget: 1600, actual: 1500 }, variable: { budget: 400, actual: 500 } },
  });
  await page.goto(rangePath(INCOME_STATEMENT_PATH, JUNE_DAYS.from, JUNE_DAYS.to));
  await expectParts(statementTable(page, 'Revenue'), 'Revenue', ['4,000', '80.0%'], ['1,000', '20.0%']);
  await expectParts(statementTable(page, 'Expenses'), 'Expenses', ['1,500', '75.0%'], ['500', '25.0%']);
  await page.goto(budgetPath(JUNE));
  await expectFigures(budgetTable(page, 'Summary'), [
    ['Fixed revenue', '4,000', '4,000', '0', '100%'],
    ['Variable revenue', '2,000', '1,000', '1,000', '50%'],
    ['Fixed expenses', '1,600', '1,500', '100', '94%'],
    ['Variable expenses', '400', '500', '100', '125%'],
  ]);
});
