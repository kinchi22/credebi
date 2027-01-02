import { describe, expect, it } from 'vitest';
import {
  domainError,
  err,
  isErr,
  isOk,
  ok,
  type AccountId,
  type EntryId,
  type Money,
  type UserId,
} from '@repo/contracts';
import { inMemoryAccounts } from '../../accounts/application/in-memory-accounts';
import { accountNames, type Account } from '../../accounts/domain/account';
import { SIGNED_OUT } from '../../auth/domain/auth-context';
import { makeEntry, type Entry } from '../domain/entry';
import { type SearchCriteriaDraft } from '../domain/search-criteria';
import { type EntryRepository } from '../ports/entry-repository';
import { createGetAccountTrend } from './get-account-trend';
import { createGetAssetsAndLiabilities } from './get-assets-and-liabilities';
import { inMemoryEntries } from './in-memory-entries';

const ADA = '01920000-0000-7000-8000-0000000000a1' as UserId;
const GRACE = '01920000-0000-7000-8000-0000000000a2' as UserId;
const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;
const FOOD = '01920000-0000-7000-8000-00000000c005' as AccountId;

const account = (id: AccountId, accountType: Account['accountType'], name: string): Account => ({
  id,
  accountType,
  groupId: null,
  name,
  description: null,
  position: 0,
  activeFrom: '2000-01-01',
  activeUntil: null,
  fixed: false,
});

const SALARY = '01920000-0000-7000-8000-00000000c004' as AccountId;

const CHART = [account(CASH, 'asset', 'Cash'), account(FOOD, 'expense', 'Food'), account(SALARY, 'revenue', 'Salary')];

const { accounts, hold } = inMemoryAccounts();
hold(ADA, CHART);
hold(GRACE, CHART);

let sequence = 0;

function entry(entryDate: string, amount: number, title = '', memo = ''): Entry {
  sequence += 1;
  const made = makeEntry(
    {
      entryDate,
      title,
      memo,
      lines: [
        { account: FOOD, side: 'debit', amount: amount as Money },
        { account: CASH, side: 'credit', amount: amount as Money },
      ],
    },
    {
      id: `01920000-0000-7000-8000-${String(sequence).padStart(12, '0')}` as EntryId,
      createdAt: new Date(Date.UTC(2026, 8, 1, 0, 0, sequence)),
      enteredAt: new Date(Date.UTC(2026, 8, 1, 0, 0, sequence)),
    },
    accountNames(CHART),
  );
  expect(isOk(made), 'test setup built an entry that breaks a rule').toBe(true);
  return isOk(made) ? made.value : ({} as Entry);
}

const RANGE = { from: '2026-06-10', to: '2026-06-11', account: FOOD };

async function held(entries: EntryRepository): Promise<void> {
  await entries.save(ADA, entry('2026-06-09', 9000));
  await entries.save(ADA, entry('2026-06-10', 100, 'Lunch'));
  await entries.save(ADA, entry('2026-06-10', 900, 'Taxi', 'late'));
  await entries.save(GRACE, entry('2026-06-11', 5));
}

async function trendOf(draft: SearchCriteriaDraft, userId: UserId = ADA) {
  const { entries } = inMemoryEntries();
  await held(entries);
  return createGetAccountTrend({ entries, accounts })({ userId }, draft);
}

const unreadable: EntryRepository = {
  ...inMemoryEntries().entries,
  dailyAccountTotals: () => Promise.reject(new Error('The books were read.')),
};

describe('createGetAccountTrend', () => {
  it("draws the signed-in User's matching amounts of each day of the range", async () => {
    await expect(trendOf(RANGE)).resolves.toEqual(
      ok({
        figure: 'amount',
        accountType: 'expense',
        days: [
          { day: '2026-06-10', amount: 1000 },
          { day: '2026-06-11', amount: 0 },
        ],
        change: 1000,
      }),
    );
  });

  it('draws a revenue Account too', async () => {
    const { entries } = inMemoryEntries();
    const pay = entry('2026-06-10', 300);
    await entries.save(ADA, {
      ...pay,
      lines: pay.lines.map((line) => (line.account === FOOD ? { ...line, account: SALARY } : line)),
    });

    const trend = await createGetAccountTrend({ entries, accounts })({ userId: ADA }, { ...RANGE, account: SALARY });

    expect(trend.ok && trend.value?.accountType).toBe('revenue');
  });

  it('draws an asset Account as its balance, everything before the range included', async () => {
    await expect(trendOf({ ...RANGE, account: CASH })).resolves.toEqual(
      ok({
        figure: 'balance',
        accountType: 'asset',
        days: [
          { day: '2026-06-10', amount: -10000 },
          { day: '2026-06-11', amount: -10000 },
        ],
        change: -1000,
        balance: -10000,
      }),
    );
  });

  it("draws a narrowed asset Account as each day's change, with nothing from before the range", async () => {
    await expect(trendOf({ ...RANGE, account: CASH, title: 'lunch' })).resolves.toEqual(
      ok({
        figure: 'change',
        accountType: 'asset',
        days: [
          { day: '2026-06-10', amount: -100 },
          { day: '2026-06-11', amount: 0 },
        ],
        change: -100,
      }),
    );
  });

  it('draws a narrowed asset Account whatever the amounts before the range come to', async () => {
    const { entries } = inMemoryEntries();
    await entries.save(ADA, entry('2026-06-01', Number.MAX_SAFE_INTEGER, 'Lunch'));
    await entries.save(ADA, entry('2026-06-02', Number.MAX_SAFE_INTEGER, 'Lunch'));
    await entries.save(ADA, entry('2026-06-10', 100, 'Lunch'));

    const trend = await createGetAccountTrend({ entries, accounts })({ userId: ADA }, { ...RANGE, account: CASH, title: 'lunch' });

    expect(trend.ok && trend.value).toMatchObject({ change: -100 });
  });

  it('has no trend for a balance with no Entry in the range, though one came before it', async () => {
    await expect(trendOf({ account: CASH, from: '2026-06-11', to: '2026-06-12' })).resolves.toEqual(ok(undefined));
  });

  it('ends on the balance Assets and liabilities shows on that day', async () => {
    const { entries } = inMemoryEntries();
    await held(entries);
    await entries.save(ADA, entry('2026-06-12', 70));
    const auth = { userId: ADA };

    const trend = await createGetAccountTrend({ entries, accounts })(auth, { ...RANGE, account: CASH });
    const report = await createGetAssetsAndLiabilities({ entries, accounts })(auth, RANGE.to);

    const listed = report.ok
      ? report.value.assets.rows.find((row) => row.kind === 'account' && row.account === CASH)
      : undefined;
    expect(trend.ok && trend.value).toMatchObject({ balance: listed?.total });
    expect(listed?.total).toBe(-10000);
  });

  it.each([
    ['daily balance', { account: CASH }, { figure: 'balance', accountType: 'asset' }],
    ['daily change', { account: CASH, title: 'Lunch' }, { figure: 'change', accountType: 'asset' }],
    ['daily amount', { account: FOOD }, { figure: 'amount', accountType: 'expense' }],
  ])('says a trend too large to draw is a %s', async (_heading, narrowed, kind) => {
    const { entries } = inMemoryEntries();
    await entries.save(ADA, entry('2026-06-10', Number.MAX_SAFE_INTEGER, 'Lunch'));
    await entries.save(ADA, entry('2026-06-10', Number.MAX_SAFE_INTEGER, 'Lunch'));

    const trend = await createGetAccountTrend({ entries, accounts })({ userId: ADA }, { ...RANGE, ...narrowed });

    expect(trend).toEqual(ok({ ...kind, undrawn: 'sumTooLarge' }));
  });

  it('answers with the failure of a chart that cannot be read', async () => {
    const failure = err(domainError('DEPENDENCY_UNAVAILABLE', 'down'));
    const unread = { ...accounts, readChart: () => Promise.resolve(failure) };

    const trend = await createGetAccountTrend({ entries: unreadable, accounts: unread })({ userId: ADA }, RANGE);

    expect(trend).toEqual(failure);
  });

  it.each([
    ['a Title term', { title: ' lunch ' }, 100],
    ['a memo term', { memo: 'LATE' }, 900],
  ])('counts only the Entries %s matches', async (_term, narrowed, amount) => {
    const trend = await trendOf({ ...RANGE, ...narrowed });

    expect(trend.ok && trend.value).toMatchObject({ change: amount });
  });

  it('has no trend for a search with no Account, without reading the books', async () => {
    const trend = await createGetAccountTrend({ entries: unreadable, accounts })({ userId: ADA }, {
      from: RANGE.from,
      to: RANGE.to,
    });

    expect(trend).toEqual(ok(undefined));
  });

  it.each([
    ['an empty From', { to: '2026-06-11', account: FOOD }, ['2026-06-09', '2026-06-10', '2026-06-11']],
    ['an empty To', { from: '2026-06-08', account: FOOD }, ['2026-06-08', '2026-06-09', '2026-06-10']],
    ['both ends empty', { account: CASH }, ['2026-06-09', '2026-06-10']],
  ])("draws a search with %s over the signed-in User's matching days", async (_case, draft, days) => {
    const trend = await trendOf(draft);

    expect(trend.ok && trend.value && 'days' in trend.value && trend.value.days.map(({ day }) => day)).toEqual(days);
  });

  it.each([
    ['a balance', CASH],
    ['bars', FOOD],
  ])('has no trend of %s with To empty and nothing on or after From', async (_case, id) => {
    await expect(trendOf({ from: '2026-06-11', account: id })).resolves.toEqual(ok(undefined));
  });

  it('asks for a narrower range past ten years', async () => {
    await expect(trendOf({ from: '2010-03-01', to: '2026-06-11', account: CASH })).resolves.toEqual(
      ok({ figure: 'balance', accountType: 'asset', undrawn: 'rangeTooLong' }),
    );
  });

  it('refuses what Entry search refuses, without reading the books', async () => {
    const trend = await createGetAccountTrend({ entries: unreadable, accounts })({ userId: ADA }, {
      ...RANGE,
      from: '2026-06-12',
    });

    expect(isErr(trend) && trend.error.code).toBe('INVALID_INPUT');
  });

  it('refuses a caller who is not signed in without reading the books', async () => {
    const trend = await createGetAccountTrend({ entries: unreadable, accounts })(SIGNED_OUT, RANGE);

    expect(isErr(trend) && trend.error.code).toBe('UNAUTHENTICATED');
  });

  it('answers with the failure of books that cannot be read', async () => {
    const failure = err(domainError('DEPENDENCY_UNAVAILABLE', 'down'));
    const entries: EntryRepository = { ...unreadable, dailyAccountTotals: () => Promise.resolve(failure) };

    await expect(createGetAccountTrend({ entries, accounts })({ userId: ADA }, RANGE)).resolves.toEqual(failure);
  });
});
