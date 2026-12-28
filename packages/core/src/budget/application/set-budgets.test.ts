import { domainError, err, ok, type AccountId, type Money, type UserId } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { inMemoryAccounts } from '../../accounts/application/in-memory-accounts';
import { type Account } from '../../accounts/domain/account';
import { SIGNED_OUT } from '../../auth/domain/auth-context';
import { inMemoryBudgets } from './in-memory-budgets';
import { createSetBudgets } from './set-budgets';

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
const SALARY = account(2, 'revenue', 'Salary');
const FOOD = account(3, 'expense', 'Food');
const BUS = account(4, 'expense', 'Bus');
const PET = account(5, 'expense', 'Pet');
const ENDED = { ...account(6, 'expense', 'Ended'), activeUntil: '2026-05-31', fixed: false };
const LATER = { ...account(7, 'expense', 'Later'), activeFrom: '2026-07-01' };
const THEIRS = account(8, 'expense', 'Theirs');

const budget = (of: Account, amount: number) => ({ account: of.id, amount: amount as Money });

const JUNE = '2026-06';

function books() {
  const held = inMemoryAccounts();
  held.hold(ADA, [CASH, SALARY, FOOD, BUS, PET, ENDED, LATER]);
  held.hold(GRACE, [THEIRS]);
  const budgets = inMemoryBudgets();
  const set = createSetBudgets({ accounts: held.accounts, budgets });
  const june = async (userId = ADA) => {
    const read = await budgets.readMonth(userId, JUNE);
    if (!read.ok) throw new Error('setup');
    return new Map(read.value.map(({ account: id, amount }) => [id, amount]));
  };
  return { accounts: held.accounts, budgets, set, june };
}

const held = (...amounts: ReturnType<typeof budget>[]) =>
  new Map(amounts.map(({ account: id, amount }) => [id, amount]));

const ada = { userId: ADA };

describe('createSetBudgets', () => {
  it('sets the Accounts it names and keeps every other Account and month', async () => {
    const { budgets, set, june } = books();
    await budgets.replaceMonth(ADA, '2026-05', [budget(FOOD, 1)]);
    await budgets.replaceMonth(ADA, JUNE, [budget(FOOD, 100), budget(BUS, 80)]);

    const answer = await set(ada, { month: JUNE, amounts: [budget(FOOD, 700), budget(SALARY, 2000)] });

    expect(answer).toEqual(ok(undefined));
    expect(await june()).toEqual(held(budget(FOOD, 700), budget(BUS, 80), budget(SALARY, 2000)));
    expect(await budgets.readMonth(ADA, '2026-05')).toEqual(ok([budget(FOOD, 1)]));
  });

  it('clears a Budget for an amount of 0, keeping no row for it', async () => {
    const { budgets, set } = books();
    await budgets.replaceMonth(ADA, JUNE, [budget(FOOD, 100), budget(BUS, 80)]);

    await set(ada, { month: JUNE, amounts: [budget(BUS, 0), budget(PET, 0)] });

    expect(await budgets.readMonth(ADA, JUNE)).toEqual(ok([budget(FOOD, 100)]));
  });

  it.each([
    ['an unknown Account', account(9, 'expense', 'Gone'), 1, 'INVALID_INPUT'],
    ["another User's Account", THEIRS, 1, 'INVALID_INPUT'],
    ['an Account neither revenue nor expense', CASH, 1, 'INVALID_INPUT'],
    ['an Account that ended before the month', ENDED, 1, 'INVALID_INPUT'],
    ['an Account that starts after the month', LATER, 1, 'INVALID_INPUT'],
    ['an Account named twice', FOOD, 1, 'INVALID_INPUT'],
    ['an amount below 0', BUS, -1, 'INVALID_AMOUNT'],
    ['a fraction', BUS, 1.5, 'INVALID_AMOUNT'],
  ] as const)('refuses %s, naming it and changing nothing', async (_, faulty, amount, code) => {
    const { budgets, set, june } = books();
    await budgets.replaceMonth(ADA, JUNE, [budget(FOOD, 100)]);

    const answer = await set(ada, { month: JUNE, amounts: [budget(FOOD, 5), budget(faulty, amount)] });

    expect(answer).toMatchObject({
      ok: false,
      error: { code, message: expect.stringContaining(faulty.id) as unknown },
    });
    expect(await june()).toEqual(held(budget(FOOD, 100)));
  });

  it.each([
    ['expense', FOOD, BUS],
    ['revenue', SALARY, account(9, 'revenue', 'Bonus')],
  ])('refuses a change after which the %s Budgets of the month pass the Money limit, counting those it does not name', async (_, stored, added) => {
    const { accounts, budgets, set, june } = books();
    if (added.accountType === 'revenue') await accounts.addAccount(ADA, added);
    await budgets.replaceMonth(ADA, JUNE, [budget(stored, Number.MAX_SAFE_INTEGER - 10)]);

    const answer = await set(ada, { month: JUNE, amounts: [budget(added, 11)] });

    expect(answer).toEqual(
      err(domainError('INVALID_AMOUNT', 'The budgets of a month add up past what an amount can hold.')),
    );
    expect(await june()).toEqual(held(budget(stored, Number.MAX_SAFE_INTEGER - 10)));
    expect(await set(ada, { month: JUNE, amounts: [budget(added, 10)] })).toEqual(ok(undefined));
  });

  it('counts the amount a change replaces only once against the limit', async () => {
    const { budgets, set, june } = books();
    await budgets.replaceMonth(ADA, JUNE, [budget(FOOD, Number.MAX_SAFE_INTEGER)]);

    await set(ada, { month: JUNE, amounts: [budget(FOOD, Number.MAX_SAFE_INTEGER - 1), budget(BUS, 1)] });

    expect(await june()).toEqual(held(budget(FOOD, Number.MAX_SAFE_INTEGER - 1), budget(BUS, 1)));
  });

  it('keeps a stored amount the Active period hides, leaving it out of the limit', async () => {
    const { budgets, set, june } = books();
    await budgets.replaceMonth(ADA, JUNE, [budget(ENDED, Number.MAX_SAFE_INTEGER)]);

    await set(ada, { month: JUNE, amounts: [budget(FOOD, 5)] });

    expect(await june()).toEqual(held(budget(ENDED, Number.MAX_SAFE_INTEGER), budget(FOOD, 5)));
  });

  it('keeps both of two changes made at once to different Accounts', async () => {
    const { set, june } = books();

    await Promise.all([
      set(ada, { month: JUNE, amounts: [budget(FOOD, 1)] }),
      set(ada, { month: JUNE, amounts: [budget(BUS, 2)] }),
    ]);

    expect(await june()).toEqual(held(budget(FOOD, 1), budget(BUS, 2)));
  });

  it('refuses what is not a month', async () => {
    const { set } = books();

    expect(await set(ada, { month: 'June', amounts: [budget(FOOD, 1)] })).toMatchObject({
      error: { code: 'INVALID_INPUT' },
    });
  });

  it('answers nobody signed out', async () => {
    const { set } = books();

    expect(await set(SIGNED_OUT, { month: JUNE, amounts: [budget(FOOD, 1)] })).toMatchObject({
      error: { code: 'UNAUTHENTICATED' },
    });
  });

  it('passes on the failure of reading the Chart of accounts, changing nothing', async () => {
    const { accounts, budgets, june } = books();
    const down = err(domainError('DEPENDENCY_UNAVAILABLE', 'Down.'));
    const set = createSetBudgets({ accounts: { ...accounts, readChart: () => Promise.resolve(down) }, budgets });

    expect(await set(ada, { month: JUNE, amounts: [budget(FOOD, 1)] })).toEqual(down);
    expect(await june()).toEqual(held());
  });
});
