import {
  domainError,
  err,
  ok,
  type AccountGroupId,
  type AccountId,
  type EntryId,
  type Money,
  type UserId,
} from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { inMemoryAccounts } from '../../accounts/application/in-memory-accounts';
import { accountNames, type Account } from '../../accounts/domain/account';
import { SIGNED_OUT } from '../../auth/domain/auth-context';
import { inMemoryEntries } from '../../entries/application/in-memory-entries';
import { makeEntry } from '../../entries/domain/entry';
import { type EntryRepository } from '../../entries/ports/entry-repository';
import { createGetBudgetPlan } from './get-budget-plan';
import { createGetBudgetReport } from './get-budget-report';
import { inMemoryBudgets } from './in-memory-budgets';
import { createSaveBudget } from './save-budget';

const ADA = '01920000-0000-7000-8000-0000000000a1' as UserId;
const GRACE = '01920000-0000-7000-8000-0000000000a2' as UserId;

const account = (n: number, accountType: Account['accountType'], name: string): Account => ({
  id: `01920000-0000-7000-8000-00000000c00${String(n)}` as AccountId,
  accountType,
  groupId: null,
  name,
  description: null,
  position: n,
  activeFrom: '2026-01-01',
  activeUntil: null,
  fixed: false,
});

const CASH = account(1, 'asset', 'Cash');
const FOOD = account(3, 'expense', 'Food');

const SALARY = account(4, 'revenue', 'Salary');
const LIVING = '01920000-0000-7000-8000-00000000d001' as AccountGroupId;

async function postOn(
  entries: EntryRepository,
  entryDate: string,
  debit: Account,
  credit: Account,
  amount: number,
) {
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
      id: `01920000-0000-7000-8000-${entryDate.replaceAll('-', '').padStart(12, '0')}` as EntryId,
      createdAt: new Date('2026-10-01T00:00:00.000Z'),
      enteredAt: new Date('2026-10-01T00:00:00.000Z'),
    },
    accountNames([debit, credit]),
  );
  if (!made.ok) throw new Error('setup');
  await entries.save(ADA, made.value);
}

async function books() {
  const held = inMemoryAccounts();
  held.hold(ADA, [CASH, FOOD]);
  held.hold(GRACE, [CASH, FOOD]);
  const stored = inMemoryEntries();
  const made = makeEntry(
    {
      entryDate: '2026-06-30',
      title: '',
      memo: '',
      lines: [
        { account: FOOD.id, side: 'debit', amount: 120 as Money },
        { account: CASH.id, side: 'credit', amount: 120 as Money },
      ],
    },
    {
      id: '01920000-0000-7000-8000-000000000001' as EntryId,
      createdAt: new Date('2026-10-01T00:00:00.000Z'),
      enteredAt: new Date('2026-10-01T00:00:00.000Z'),
    },
    accountNames([CASH, FOOD]),
  );
  if (!made.ok) throw new Error('setup');
  await stored.entries.save(ADA, made.value);
  const dependencies = { accounts: held.accounts, entries: stored.entries, budgets: inMemoryBudgets() };
  return {
    dependencies,
    report: createGetBudgetReport(dependencies),
    plan: createGetBudgetPlan(dependencies),
    save: createSaveBudget(dependencies),
  };
}

const ada = { userId: ADA };
const foodBudget = (amount: number) => [{ account: FOOD.id, amount: amount as Money }];
const oneMonth = (month: string) => ({ from: month, to: month });

describe('the Budget use cases', () => {
  it('reads a saved month against the actual of that month', async () => {
    const { report, save } = await books();

    await save(ada, { month: '2026-06', amounts: foodBudget(100) });

    expect(await report(ada, oneMonth('2026-06'))).toMatchObject({
      ok: true,
      value: { expense: { budget: 100, actual: 120 }, netIncome: { budget: -100, actual: -120 } },
    });
    expect(await report(ada, oneMonth('2026-07'))).toMatchObject({ value: { expense: { budget: 0, actual: 0 } } });
    expect(await report({ userId: GRACE }, oneMonth('2026-06'))).toMatchObject({
      value: { expense: { budget: 0, actual: 0 } },
    });
  });

  it('sums the Budgets and the actuals of a range of months, both ends included', async () => {
    const { report, save } = await books();
    for (const [month, amount] of [['2026-04', 1000], ['2026-05', 100], ['2026-06', 20], ['2026-07', 3], ['2026-08', 4000]] as const) {
      await save(ada, { month, amounts: foodBudget(amount) });
    }

    expect(await report(ada, { from: '2026-05', to: '2026-07' })).toMatchObject({
      ok: true,
      value: {
        expense: { budget: 123, actual: 120, rows: [{ name: 'Food', budget: 123, actual: 120 }] },
        netIncome: { budget: -123, actual: -120 },
      },
    });
    expect(await report({ userId: GRACE }, { from: '2026-05', to: '2026-07' })).toMatchObject({
      value: { expense: { budget: 0, actual: 0 } },
    });
  });

  it.each([
    ['reversed', { from: '2026-07', to: '2026-06' }],
    ['longer than 600 months', { from: '1976-06', to: '2026-06' }],
    ['ending in no month', { from: '2026-06', to: '2026-13' }],
  ])('refuses a range that is %s', async (_, range) => {
    const { report } = await books();

    expect(await report(ada, range)).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } });
  });

  it('answers a range of 600 months', async () => {
    const { report, save } = await books();
    await save(ada, { month: '2026-06', amounts: foodBudget(100) });

    expect(await report(ada, { from: '1976-07', to: '2026-06' })).toMatchObject({
      ok: true,
      value: { expense: { budget: 100 } },
    });
  });

  it('refuses a range whose Budgets add up past what an amount can hold', async () => {
    const { report, save } = await books();
    for (const month of ['2026-05', '2026-06']) {
      await save(ada, { month, amounts: foodBudget(Number.MAX_SAFE_INTEGER) });
    }

    expect(await report(ada, { from: '2026-05', to: '2026-06' })).toMatchObject({
      ok: false,
      error: { code: 'INVALID_AMOUNT' },
    });
  });

  it('refuses a range whose actuals add up past what an amount can hold', async () => {
    const { dependencies, report } = await books();
    const rent = account(5, 'expense', 'Rent');
    await dependencies.accounts.addAccount(ADA, rent);
    await dependencies.accounts.addAccount(ADA, SALARY);
    await postOn(dependencies.entries, '2026-07-01', rent, SALARY, Number.MAX_SAFE_INTEGER);

    expect(await report(ada, { from: '2026-06', to: '2026-07' })).toMatchObject({
      ok: false,
      error: { code: 'INVALID_AMOUNT' },
    });
  });

  it("refuses a plan whose last month's actuals add up past what an amount can hold", async () => {
    const { dependencies, plan } = await books();
    await postOn(dependencies.entries, '2026-06-01', FOOD, CASH, Number.MAX_SAFE_INTEGER);
    await postOn(dependencies.entries, '2026-06-02', FOOD, CASH, Number.MAX_SAFE_INTEGER);

    expect(await plan(ada, '2026-07')).toMatchObject({ ok: false, error: { code: 'INVALID_AMOUNT' } });
  });

  it('sums a range for revenue and an Account group, with actuals from its first day to its last', async () => {
    const { dependencies, report, save } = await books();
    await dependencies.accounts.addGroup(ADA, {
      id: LIVING,
      accountType: 'expense',
      name: 'Living',
      description: null,
      position: 0,
      collapsed: false,
    });
    await dependencies.accounts.updateAccount(ADA, { ...FOOD, groupId: LIVING });
    await dependencies.accounts.addAccount(ADA, SALARY);
    for (const [month, amount] of [['2026-07', 100], ['2026-08', 20]] as const) {
      await save(ada, {
        month,
        amounts: [...foodBudget(amount), { account: SALARY.id, amount: (amount * 10) as Money }],
      });
    }
    await postOn(dependencies.entries, '2026-07-01', FOOD, CASH, 1);
    await postOn(dependencies.entries, '2026-08-31', FOOD, CASH, 2);
    await postOn(dependencies.entries, '2026-09-01', FOOD, CASH, 4000);
    await postOn(dependencies.entries, '2026-07-01', CASH, SALARY, 300);
    await postOn(dependencies.entries, '2026-08-31', CASH, SALARY, 50);

    expect(await report(ada, { from: '2026-07', to: '2026-08' })).toMatchObject({
      ok: true,
      value: {
        revenue: { budget: 1200, actual: 350, rows: [{ name: 'Salary', budget: 1200, actual: 350 }] },
        expense: {
          budget: 120,
          actual: 3,
          rows: [{ kind: 'group', budget: 120, actual: 3, accounts: [{ name: 'Food', budget: 120, actual: 3 }] }],
        },
        netIncome: { budget: 1080, actual: 347 },
      },
    });
  });

  it('plans a month with the budget and actual of the month before', async () => {
    const { plan, save } = await books();
    await save(ada, { month: '2026-06', amounts: foodBudget(100) });

    expect(await plan(ada, '2026-07')).toMatchObject({
      value: { hasLastMonth: true, expense: [{ budget: 0, lastBudget: 100, lastActual: 120 }] },
    });
    expect(await plan({ userId: GRACE }, '2026-07')).toMatchObject({
      value: { expense: [{ lastBudget: 0, lastActual: 0 }] },
    });
  });

  it('has no last month to plan from in the first month of the calendar', async () => {
    const { dependencies, plan } = await books();
    await dependencies.accounts.updateAccount(ADA, { ...FOOD, activeFrom: '0001-01-01' });

    expect(await plan(ada, '0001-01')).toMatchObject({ value: { hasLastMonth: false } });
    expect(await plan(ada, '0001-02')).toMatchObject({ value: { hasLastMonth: true } });
  });

  it('passes on the failure of reading either month, or the actuals of the month before', async () => {
    const { dependencies } = await books();
    const down = err(domainError('DEPENDENCY_UNAVAILABLE', 'Down.'));
    const noLastBudgets = {
      ...dependencies,
      budgets: {
        ...dependencies.budgets,
        readMonth: (userId: UserId, month: string) =>
          month === '2026-05' ? Promise.resolve(down) : dependencies.budgets.readMonth(userId, month),
      },
    };
    const noCurrentBudgets = {
      ...dependencies,
      budgets: {
        ...dependencies.budgets,
        readMonth: (userId: UserId, month: string) =>
          month === '2026-06' ? Promise.resolve(down) : dependencies.budgets.readMonth(userId, month),
      },
    };
    const noSums = {
      ...dependencies,
      entries: { ...dependencies.entries, accountTotals: () => Promise.resolve(down) },
    };

    for (const broken of [noCurrentBudgets, noLastBudgets, noSums]) {
      expect(await createGetBudgetPlan(broken)(ada, '2026-06')).toEqual(down);
    }
  });

  it('plans a month with what was saved for it, and the next save replaces it whole', async () => {
    const { plan, save } = await books();
    await save(ada, { month: '2026-06', amounts: foodBudget(100) });

    expect(await plan(ada, '2026-06')).toMatchObject({ value: { expense: [{ name: 'Food', budget: 100 }] } });

    await save(ada, { month: '2026-06', amounts: [] });

    expect(await plan(ada, '2026-06')).toMatchObject({ value: { expense: [{ budget: 0 }] } });
  });

  it('writes nothing when the save is refused', async () => {
    const { plan, save } = await books();
    await save(ada, { month: '2026-06', amounts: foodBudget(100) });

    const refused = await save(ada, {
      month: '2026-06',
      amounts: [...foodBudget(5), { account: CASH.id, amount: 1 as Money }],
    });

    expect(refused).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } });
    expect(await plan(ada, '2026-06')).toMatchObject({ value: { expense: [{ budget: 100 }] } });
  });

  it.each(['2026-13', '2026-6', 'June'])('refuses %j as a month', async (month) => {
    const { report, plan, save } = await books();

    for (const answer of [await report(ada, oneMonth(month)), await plan(ada, month), await save(ada, { month, amounts: [] })]) {
      expect(answer).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } });
    }
  });

  it('passes on the failure of whatever it could not read, writing nothing', async () => {
    const { dependencies } = await books();
    const down = err(domainError('DEPENDENCY_UNAVAILABLE', 'Down.'));
    const fails = () => Promise.resolve(down);
    const noChart = { ...dependencies, accounts: { ...dependencies.accounts, readChart: fails } };
    const noSums = { ...dependencies, entries: { ...dependencies.entries, accountTotals: fails } };
    const noBudgets = { ...dependencies, budgets: { ...dependencies.budgets, readMonth: fails, readRange: fails } };

    for (const broken of [noChart, noSums, noBudgets]) {
      expect(await createGetBudgetReport(broken)(ada, oneMonth('2026-06'))).toEqual(down);
    }
    for (const broken of [noChart, noBudgets]) {
      expect(await createGetBudgetPlan(broken)(ada, '2026-06')).toEqual(down);
    }
    expect(await createSaveBudget(noChart)(ada, { month: '2026-06', amounts: foodBudget(1) })).toEqual(down);
    expect(await dependencies.budgets.readMonth(ADA, '2026-06')).toEqual(ok([]));
  });

  it('says what it could not take for a month', async () => {
    const { plan } = await books();

    expect(await plan(ada, 'June')).toEqual(err(domainError('INVALID_INPUT', '"June" is not a month.')));
  });

  it('drops the stored amount of an Account whose Active period no longer reaches the month', async () => {
    const { dependencies, plan, save } = await books();
    await save(ada, { month: '2026-06', amounts: foodBudget(100) });
    const ended = { ...FOOD, activeUntil: '2026-05-31' };
    await dependencies.accounts.updateAccount(ADA, ended);

    await save(ada, { month: '2026-06', amounts: [] });
    await dependencies.accounts.updateAccount(ADA, FOOD);

    expect(await plan(ada, '2026-06')).toMatchObject({ value: { expense: [{ budget: 0 }] } });
  });

  it('saves the rest of a plan once the amount of an Account ended since it was opened is cleared', async () => {
    const { dependencies, save, plan } = await books();
    const ended = { ...FOOD, activeUntil: '2026-05-31' };
    await dependencies.accounts.updateAccount(ADA, ended);

    const refused = await save(ada, { month: '2026-06', amounts: foodBudget(100) });
    const saved = await save(ada, { month: '2026-06', amounts: [] });

    expect(refused).toMatchObject({ error: { code: 'INVALID_INPUT' } });
    expect(saved).toEqual(ok(undefined));
    expect(await plan(ada, '2026-06')).toMatchObject({ value: { expense: [] } });
  });

  it('reads with as many repository calls for many Accounts as for one, and one more for several months', async () => {
    const callsFor = async (accounts: number, to: string): Promise<readonly string[]> => {
      const { dependencies } = await books();
      for (let n = 0; n < accounts; n += 1) {
        const added = await dependencies.accounts.addAccount(ADA, { ...FOOD, name: `Food ${String(n)}`, id: `01920000-0000-7000-8000-${String(100_000_000_000 + n)}` as AccountId });
        expect(added.ok).toBe(true);
      }
      const calls: string[] = [];
      const counted = <Repository extends object>(repository: Repository): Repository =>
        new Proxy(repository, {
          get: (target, name, receiver) => {
            calls.push(String(name));
            return Reflect.get(target, name, receiver) as unknown;
          },
        });
      const watched = {
        accounts: counted(dependencies.accounts),
        entries: counted(dependencies.entries),
        budgets: counted(dependencies.budgets),
      };
      await createGetBudgetReport(watched)(ada, { from: '2026-01', to });
      await createGetBudgetPlan(watched)(ada, '2026-06');
      return calls;
    };

    const few = await callsFor(1, '2026-01');

    expect(few).toHaveLength(7);
    expect(await callsFor(40, '2026-01')).toEqual(few);
    const several = await callsFor(1, '2026-12');
    expect(several).toHaveLength(8);
    expect(await callsFor(40, '2026-12')).toEqual(several);
  });

  it.each(['0001-01', '9999-12'])('saves and reads %s, at an end of the calendar', async (month) => {
    const { dependencies } = await books();
    await dependencies.accounts.updateAccount(ADA, { ...FOOD, activeFrom: '0001-01-01' });
    const save = createSaveBudget(dependencies);

    expect(await save(ada, { month, amounts: foodBudget(7) })).toEqual(ok(undefined));

    expect(await createGetBudgetReport(dependencies)(ada, oneMonth(month))).toMatchObject({ value: { expense: { budget: 7 } } });
    expect(await createGetBudgetPlan(dependencies)(ada, month)).toMatchObject({ value: { expense: [{ budget: 7 }] } });
  });

  it('answers nobody signed out', async () => {
    const { report, plan, save } = await books();

    for (const answer of [
      await report(SIGNED_OUT, oneMonth('2026-06')),
      await plan(SIGNED_OUT, '2026-06'),
      await save(SIGNED_OUT, { month: '2026-06', amounts: [] }),
    ]) {
      expect(answer).toMatchObject({ ok: false, error: { code: 'UNAUTHENTICATED' } });
    }
  });
});

describe('the Unbudgeted months of a budget report', () => {
  const down = domainError('DEPENDENCY_UNAVAILABLE', 'The books are unreachable.');
  const unreadableByMonth = (entries: EntryRepository): EntryRepository => ({
    ...entries,
    monthlyAccountTotalsWithin: () => Promise.resolve(err(down)),
  });

  it('names those of a range that have actuals and no Budget, in calendar order', async () => {
    const { dependencies, report, save } = await books();
    await postOn(dependencies.entries, '2026-08-31', FOOD, CASH, 2);
    await postOn(dependencies.entries, '2026-04-01', FOOD, CASH, 3);
    await postOn(dependencies.entries, '2026-07-01', FOOD, CASH, 4);
    await postOn(dependencies.entries, '2026-03-31', FOOD, CASH, 5);
    await postOn(dependencies.entries, '2026-09-01', FOOD, CASH, 6);
    await save(ada, { month: '2026-07', amounts: foodBudget(100) });

    expect(await report(ada, { from: '2026-04', to: '2026-08' })).toMatchObject({
      value: { unbudgetedMonths: ['2026-04', '2026-06', '2026-08'] },
    });
  });

  it('names a single month with actuals and no Budget, reading no monthly totals', async () => {
    const { dependencies } = await books();
    const report = createGetBudgetReport({ ...dependencies, entries: unreadableByMonth(dependencies.entries) });

    expect(await report(ada, oneMonth('2026-06'))).toMatchObject({ value: { unbudgetedMonths: ['2026-06'] } });
    expect(await report(ada, oneMonth('2026-07'))).toMatchObject({ value: { unbudgetedMonths: [] } });
  });

  it('reads no monthly totals for a range whose every month has a Budget', async () => {
    const { dependencies, save } = await books();
    for (const month of ['2026-06', '2026-07']) {
      await save(ada, { month, amounts: foodBudget(100) });
    }
    const report = createGetBudgetReport({ ...dependencies, entries: unreadableByMonth(dependencies.entries) });

    expect(await report(ada, { from: '2026-06', to: '2026-07' })).toMatchObject({ value: { unbudgetedMonths: [] } });
  });

  it('fails when the monthly totals it needs cannot be read', async () => {
    const { dependencies } = await books();
    const report = createGetBudgetReport({ ...dependencies, entries: unreadableByMonth(dependencies.entries) });

    expect(await report(ada, { from: '2026-06', to: '2026-07' })).toEqual(err(down));
  });
});
