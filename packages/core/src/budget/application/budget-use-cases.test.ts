import {
  domainError,
  err,
  ok,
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
});

const CASH = account(1, 'asset', 'Cash');
const FOOD = account(3, 'expense', 'Food');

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

describe('the Budget use cases', () => {
  it('reads a saved month against the actual of that month', async () => {
    const { report, save } = await books();

    await save(ada, { month: '2026-06', amounts: foodBudget(100) });

    expect(await report(ada, '2026-06')).toMatchObject({
      ok: true,
      value: { expense: { budget: 100, actual: 120 }, netIncome: { budget: -100, actual: -120 } },
    });
    expect(await report(ada, '2026-07')).toMatchObject({ value: { expense: { budget: 0, actual: 0 } } });
    expect(await report({ userId: GRACE }, '2026-06')).toMatchObject({
      value: { expense: { budget: 0, actual: 0 } },
    });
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

    for (const answer of [await report(ada, month), await plan(ada, month), await save(ada, { month, amounts: [] })]) {
      expect(answer).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } });
    }
  });

  it('passes on the failure of whatever it could not read, writing nothing', async () => {
    const { dependencies } = await books();
    const down = err(domainError('DEPENDENCY_UNAVAILABLE', 'Down.'));
    const fails = () => Promise.resolve(down);
    const noChart = { ...dependencies, accounts: { ...dependencies.accounts, readChart: fails } };
    const noSums = { ...dependencies, entries: { ...dependencies.entries, accountTotals: fails } };
    const noBudgets = { ...dependencies, budgets: { ...dependencies.budgets, readMonth: fails } };

    for (const broken of [noChart, noSums, noBudgets]) {
      expect(await createGetBudgetReport(broken)(ada, '2026-06')).toEqual(down);
    }
    for (const broken of [noChart, noBudgets]) {
      expect(await createGetBudgetPlan(broken)(ada, '2026-06')).toEqual(down);
    }
    expect(await createSaveBudget(noChart)(ada, { month: '2026-06', amounts: foodBudget(1) })).toEqual(down);
    expect(await dependencies.budgets.readMonth(ADA, '2026-06')).toEqual(ok([]));
  });

  it('says what it could not take for a month', async () => {
    const { report } = await books();

    expect(await report(ada, 'June')).toEqual(err(domainError('INVALID_INPUT', '"June" is not a month.')));
  });

  it('answers nobody signed out', async () => {
    const { report, plan, save } = await books();

    for (const answer of [
      await report(SIGNED_OUT, '2026-06'),
      await plan(SIGNED_OUT, '2026-06'),
      await save(SIGNED_OUT, { month: '2026-06', amounts: [] }),
    ]) {
      expect(answer).toMatchObject({ ok: false, error: { code: 'UNAUTHENTICATED' } });
    }
  });
});
