import { describe, expect, it } from 'vitest';
import { domainError, err, isOk, type AccountId, type EntryId, type Money, type UserId } from '@repo/contracts';
import { inMemoryAccounts } from '../../accounts/application/in-memory-accounts';
import { accountNames, type Account } from '../../accounts/domain/account';
import { SIGNED_OUT } from '../../auth/domain/auth-context';
import { makeEntry, type Entry } from '../domain/entry';
import { makeReversal } from '../domain/reversal';
import { createGetAccountBalances } from './get-account-balances';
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
  activeFrom: '2026-01-01',
  activeUntil: null,
  fixed: false,
  ...overrides,
});

const CASH = account(1, 'asset', 'Cash');
const LOAN = account(2, 'liability', 'Loan', { activeUntil: '2026-03-31', fixed: false });
const CAPITAL = account(3, 'equity', 'Capital');
const SALARY = account(4, 'revenue', 'Salary');
const FOOD = account(5, 'expense', 'Food');
const CHART = [CASH, LOAN, CAPITAL, SALARY, FOOD];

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

async function books(written: readonly Entry[], deleted: readonly Entry[] = []) {
  const held = inMemoryAccounts();
  held.hold(ADA, CHART);
  held.hold(GRACE, CHART);
  const stored = inMemoryEntries();
  for (const one of [...written, ...deleted]) {
    await stored.entries.save(ADA, one);
  }
  for (const [at, one] of deleted.entries()) {
    await stored.entries.saveReversal(
      ADA,
      makeReversal(one, {
        id: `01920000-0000-7000-8000-0000000000f${String(at)}` as EntryId,
        createdAt: new Date('2026-10-02T00:00:00.000Z'),
        enteredAt: new Date('2026-10-02T00:00:00.000Z'),
      }),
    );
  }
  return createGetAccountBalances({ entries: stored.entries, accounts: held.accounts });
}

const balancesOf = (report: Awaited<ReturnType<ReturnType<typeof createGetAccountBalances>>>) =>
  report.ok ? report.value.map(({ name, balance }) => [name, balance]) : report.error.code;

describe('createGetAccountBalances', () => {
  it('counts each Account by its Balance direction, whatever its Account type', async () => {
    const getAccountBalances = await books([
      entry('2026-01-10', CASH, CAPITAL, 10000),
      entry('2026-02-01', CASH, SALARY, 5000),
      entry('2026-02-05', FOOD, CASH, 1200),
      entry('2026-02-06', CASH, LOAN, 700),
    ]);

    expect(balancesOf(await getAccountBalances({ userId: ADA }))).toEqual([
      ['Cash', 14500],
      ['Loan', 700],
      ['Capital', 10000],
      ['Salary', 5000],
      ['Food', 1200],
    ]);
  });

  it('counts an Account past its Active period, and Entries on every day', async () => {
    const getAccountBalances = await books([
      entry('2001-01-01', CASH, CAPITAL, 3),
      entry('2026-04-15', FOOD, LOAN, 40),
      entry('9999-12-31', CASH, CAPITAL, 5),
    ]);

    expect(balancesOf(await getAccountBalances({ userId: ADA }))).toEqual([
      ['Cash', 8],
      ['Loan', 40],
      ['Capital', 8],
      ['Salary', 0],
      ['Food', 40],
    ]);
  });

  it("gives an Account no Entry names a balance of zero and counts no other User's Entries", async () => {
    const getAccountBalances = await books([entry('2026-01-10', CASH, CAPITAL, 100)]);

    expect(balancesOf(await getAccountBalances({ userId: GRACE }))).toEqual([
      ['Cash', 0],
      ['Loan', 0],
      ['Capital', 0],
      ['Salary', 0],
      ['Food', 0],
    ]);
  });

  it('leaves out a deleted Entry and its Reversal', async () => {
    const getAccountBalances = await books(
      [entry('2026-01-10', CASH, CAPITAL, 100)],
      [entry('2026-01-12', FOOD, CASH, 500)],
    );

    expect(balancesOf(await getAccountBalances({ userId: ADA }))).toEqual([
      ['Cash', 100],
      ['Loan', 0],
      ['Capital', 100],
      ['Salary', 0],
      ['Food', 0],
    ]);
  });

  it('refuses nobody, as unauthenticated', async () => {
    const getAccountBalances = await books([]);

    expect(balancesOf(await getAccountBalances(SIGNED_OUT))).toBe('UNAUTHENTICATED');
  });

  it.each([
    ['the chart of accounts', 'readChart'],
    ['the Account totals', 'accountTotals'],
  ] as const)('passes a failure to read %s through as the result', async (_what, failing) => {
    const down = domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.');
    const held = inMemoryAccounts();
    held.hold(ADA, CHART);
    const stored = inMemoryEntries();
    const getAccountBalances = createGetAccountBalances({
      entries:
        failing === 'accountTotals'
          ? { ...stored.entries, accountTotals: () => Promise.resolve(err(down)) }
          : stored.entries,
      accounts:
        failing === 'readChart' ? { ...held.accounts, readChart: () => Promise.resolve(err(down)) } : held.accounts,
    });

    expect(await getAccountBalances({ userId: ADA })).toEqual(err(down));
  });

  it('refuses balances beyond what an amount can hold', async () => {
    const getAccountBalances = await books([
      entry('2026-06-15', CASH, CAPITAL, Number.MAX_SAFE_INTEGER),
      entry('2026-06-16', CASH, CAPITAL, Number.MAX_SAFE_INTEGER),
    ]);

    expect(balancesOf(await getAccountBalances({ userId: ADA }))).toBe('INVALID_INPUT');
  });
});
