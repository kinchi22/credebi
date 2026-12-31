import { describe, expect, it } from 'vitest';
import { domainError, err, isOk, type AccountId, type EntryId, type Money, type UserId } from '@repo/contracts';
import { inMemoryAccounts } from '../../accounts/application/in-memory-accounts';
import { accountNames, type Account } from '../../accounts/domain/account';
import { SIGNED_OUT } from '../../auth/domain/auth-context';
import { makeEntry, type Entry } from '../domain/entry';
import { createGetIncomeStatement } from './get-income-statement';
import { createGetIncomeStatementTrend } from './get-income-statement-trend';
import { inMemoryEntries } from './in-memory-entries';

const ADA = '01920000-0000-7000-8000-0000000000a1' as UserId;
const GRACE = '01920000-0000-7000-8000-0000000000a2' as UserId;

const account = (
  n: number,
  accountType: Account['accountType'],
  name: string,
  overrides: Partial<Account> = {},
): Account => ({
  id: `01920000-0000-7000-8000-00000000c00${String(n)}` as AccountId,
  accountType,
  groupId: null,
  name,
  description: null,
  position: n,
  activeFrom: '2001-01-01',
  activeUntil: null,
  fixed: false,
  ...overrides,
});

const CASH = account(1, 'asset', 'Cash');
const SALES = account(4, 'revenue', 'Sales');
const EXPENSES = account(5, 'expense', 'Expenses');
const OLD_JOB = account(6, 'revenue', 'Old job', { activeUntil: '2026-06-30' });
const CHART = [CASH, SALES, EXPENSES, OLD_JOB];

const JUNE_TO_JULY = { from: '2026-06', to: '2026-07' };

let sequence = 0;

function entry(entryDate: string, debit: Account, credit: Account, amount: number): Entry {
  sequence += 1;
  const made = makeEntry(
    {
      entryDate,
      title: '',
      memo: '',
      lines: [
        { account: debit.id, side: 'debit', amount: amount as Money },
        { account: credit.id, side: 'credit', amount: amount as Money },
      ],
    },
    {
      id: `01920000-0000-7000-8000-${String(sequence).padStart(12, '0')}` as EntryId,
      createdAt: new Date('2026-10-01T00:00:00.000Z'),
      enteredAt: new Date('2026-10-01T00:00:00.000Z'),
    },
    accountNames(CHART),
  );
  expect(isOk(made), 'test setup built an entry that breaks a rule').toBe(true);
  return isOk(made) ? made.value : ({} as Entry);
}

async function booksOf(userId: UserId, written: readonly Entry[]) {
  const held = inMemoryAccounts();
  held.hold(ADA, CHART);
  held.hold(GRACE, CHART);
  const stored = inMemoryEntries();
  for (const one of written) {
    await stored.entries.save(userId, one);
  }
  return { accounts: held.accounts, entries: stored.entries };
}

describe('createGetIncomeStatementTrend', () => {
  it('gives each month, and the whole range, the totals the Income statement gives over the same days', async () => {
    const books = await booksOf(ADA, [
      entry('2026-05-31', CASH, SALES, 9000),
      entry('2026-06-01', CASH, SALES, 1000),
      entry('2026-06-30', CASH, OLD_JOB, 200),
      entry('2026-07-31', EXPENSES, CASH, 30),
      entry('2026-08-01', EXPENSES, CASH, 4000),
    ]);
    const getStatement = createGetIncomeStatement(books);

    const trend = await createGetIncomeStatementTrend(books)({ userId: ADA }, JUNE_TO_JULY, 'month');

    const statementOver = async (from: string, to: string) => {
      const statement = await getStatement({ userId: ADA }, { from, to });
      return statement.ok
        ? {
            revenue: statement.value.revenue.total,
            expense: statement.value.expense.total,
            netIncome: statement.value.netIncome,
          }
        : statement.error;
    };
    expect(trend.ok && trend.value).toEqual({
      total: await statementOver('2026-06-01', '2026-07-31'),
      unit: 'month',
      periods: [
        { from: '2026-06', to: '2026-06', partial: false, ...(await statementOver('2026-06-01', '2026-06-30')) },
        { from: '2026-07', to: '2026-07', partial: false, ...(await statementOver('2026-07-01', '2026-07-31')) },
      ],
      recorded: true,
    });
    expect(trend.ok && trend.value.total).toEqual({ revenue: 1200, expense: 30, netIncome: 1170 });
  });

  it('totals by the unit asked for', async () => {
    const books = await booksOf(ADA, [entry('2026-06-15', CASH, SALES, 500), entry('2026-07-15', CASH, SALES, 70)]);

    const trend = await createGetIncomeStatementTrend(books)({ userId: ADA }, JUNE_TO_JULY, 'year');

    expect(trend.ok && trend.value.periods).toEqual([
      { from: '2026-06', to: '2026-07', partial: true, revenue: 570, expense: 0, netIncome: 570 },
    ]);
  });

  it('answers when only the Entries before the range sum past what an amount can hold', async () => {
    const books = await booksOf(ADA, [
      entry('2026-04-15', CASH, SALES, Number.MAX_SAFE_INTEGER),
      entry('2026-05-15', CASH, SALES, Number.MAX_SAFE_INTEGER),
      entry('2026-06-15', CASH, SALES, 500),
    ]);

    const trend = await createGetIncomeStatementTrend(books)({ userId: ADA }, JUNE_TO_JULY, 'month');

    expect(trend.ok && trend.value.total.revenue).toBe(500);
  });

  it("counts no other User's Entries", async () => {
    const books = await booksOf(ADA, [entry('2026-06-15', CASH, SALES, 500)]);

    const graces = await createGetIncomeStatementTrend(books)({ userId: GRACE }, JUNE_TO_JULY, 'month');

    expect(graces.ok && graces.value.recorded).toBe(false);
    expect(graces.ok && graces.value.total.revenue).toBe(0);
  });

  it('refuses to answer for nobody, as unauthenticated', async () => {
    const trend = await createGetIncomeStatementTrend(await booksOf(ADA, []))(SIGNED_OUT, JUNE_TO_JULY, 'month');

    expect(!trend.ok && trend.error.code).toBe('UNAUTHENTICATED');
  });

  it.each([
    ['reversed', { from: '2026-08', to: '2026-06' }],
    ['longer than 600 months', { from: '1980-01', to: '2030-01' }],
    ['made of something other than calendar months', { from: '2026-06-01', to: '2026-08' }],
  ])('refuses a range %s as invalid input', async (_case, range) => {
    const trend = await createGetIncomeStatementTrend(await booksOf(ADA, []))({ userId: ADA }, range, 'month');

    expect(!trend.ok && trend.error.code).toBe('INVALID_INPUT');
  });

  it('passes a failure to read the chart of accounts through as the result', async () => {
    const down = domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.');
    const books = await booksOf(ADA, []);
    const getTrend = createGetIncomeStatementTrend({
      entries: books.entries,
      accounts: { ...books.accounts, readChart: () => Promise.resolve(err(down)) },
    });

    expect(await getTrend({ userId: ADA }, JUNE_TO_JULY, 'month')).toEqual(err(down));
  });

  it('passes a failure to read the monthly Account totals through as the result', async () => {
    const down = domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.');
    const books = await booksOf(ADA, []);
    const getTrend = createGetIncomeStatementTrend({
      accounts: books.accounts,
      entries: { ...books.entries, monthlyAccountTotalsWithin: () => Promise.resolve(err(down)) },
    });

    expect(await getTrend({ userId: ADA }, JUNE_TO_JULY, 'month')).toEqual(err(down));
  });
});
