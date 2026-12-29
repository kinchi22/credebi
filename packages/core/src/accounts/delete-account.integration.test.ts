import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import {
  domainError,
  err,
  isErr,
  isOk,
  type AccountId,
  type EntryId,
  type EntryTemplateId,
  type Money,
  type UserId,
} from '@repo/contracts';
import { createPostgresUserRepository } from '../auth/adapters/postgres-user-repository';
import { DEFAULT_SETTINGS } from '../settings/domain/settings';
import { createPostEntry } from '../entries/application/post-entry';
import { createDeleteEntry } from '../entries/application/delete-entry';
import { createPostgresBudgetRepository } from '../budget/adapters/postgres-budget-repository';
import { createSaveBudget } from '../budget/application/save-budget';
import { type BudgetRepository } from '../budget/ports/budget-repository';
import { createPostgresEntryRepository } from '../entries/adapters/postgres-entry-repository';
import { createPostgresUnitOfWork } from '../entries/adapters/postgres-unit-of-work';
import { createPostgresEntryTemplateRepository } from '../entry-templates/adapters/postgres-entry-template-repository';
import { type EntryTemplate } from '../entry-templates/domain/entry-template';
import { type Logger } from '../logging/ports/logger';
import { createPostgresAccountRemovalUnitOfWork } from './adapters/postgres-account-removal-unit-of-work';
import { createPostgresAccountRepository } from './adapters/postgres-account-repository';
import { createPostgresLockWatch } from './adapters/postgres-lock-watch';
import { createDeleteAccount } from './application/delete-account';
import { type AccountRemovalUnitOfWork } from './ports/account-removal-unit-of-work';
import { type Account } from './domain/account';

const databaseUrl = process.env['TEST_DATABASE_URL'];
if (databaseUrl === undefined) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Run integration tests with `pnpm test:integration`, ' +
      'which starts the Postgres container this suite needs.',
  );
}

const logger: Logger = {
  error: () => undefined,
  warn: () => undefined,
  info: () => undefined,
};

const users = createPostgresUserRepository(databaseUrl, logger);
const accounts = createPostgresAccountRepository(databaseUrl, logger);
const entries = createPostgresEntryRepository(databaseUrl, logger);
const entryUnitOfWork = createPostgresUnitOfWork(databaseUrl, logger);
const templates = createPostgresEntryTemplateRepository(databaseUrl, logger);
const removalUnitOfWork = createPostgresAccountRemovalUnitOfWork(databaseUrl, logger);

const budgets = createPostgresBudgetRepository(databaseUrl, logger);
const saveBudget = createSaveBudget({ accounts, budgets });

const locks = createPostgresLockWatch(databaseUrl);

const NOW = new Date('2026-12-21T02:00:00.000Z');
const deleteAccount = createDeleteAccount({ accounts, unitOfWork: removalUnitOfWork, now: () => NOW });
const postEntry = createPostEntry({
  entries,
  accounts,
  unitOfWork: entryUnitOfWork,
  newEntryId: () => randomUUID() as EntryId,
  now: () => NOW,
});
const deleteEntry = createDeleteEntry({ entries, newEntryId: () => randomUUID() as EntryId, now: () => NOW });

afterAll(async () => {
  await Promise.all([
    users.close(),
    accounts.close(),
    entries.close(),
    entryUnitOfWork.close(),
    templates.close(),
    removalUnitOfWork.close(),
    budgets.close(),
    locks.close(),
  ]);
});

const account = (name: string, position: number): Account => ({
  id: `${randomUUID().slice(0, 14)}7${randomUUID().slice(15)}` as AccountId,
  accountType: 'asset',
  groupId: null,
  name,
  description: null,
  position,
  activeFrom: '2026-01-01',
  activeUntil: null,
  fixed: false,
});

const expense = (name: string, position: number): Account => ({ ...account(name, position), accountType: 'expense' });

const budgetOf = (spent: Account, amount = 500) => ({ account: spent.id, amount: amount as Money });

async function saveBudgets(userId: UserId, month: string, ...named: readonly Account[]): Promise<void> {
  expect(isOk(await saveBudget({ userId }, { month, amounts: named.map((each) => budgetOf(each)) }))).toBe(true);
}

async function budgeted(userId: UserId, month: string): Promise<readonly string[]> {
  const read = await budgets.readMonth(userId, month);
  if (!isOk(read)) throw new Error('the budgets were not read');
  return read.value.map((each) => each.account).toSorted();
}

const idsOf = (...held: readonly Account[]): readonly string[] => held.map((each) => each.id).toSorted();

async function hideBehindDeletedEntry(userId: UserId, named: Account, against: Account): Promise<void> {
  const posted = await postBetween(userId, named, against);
  expect(isOk(await deleteEntry({ userId }, posted))).toBe(true);
}

function removalInterruptedAtTheBudgets(
  when: 'before' | 'after',
  interruption: () => void,
): AccountRemovalUnitOfWork {
  return {
    run: (work) =>
      removalUnitOfWork.run((inWork, templatesInWork, budgetsInWork) => {
        const interrupted: BudgetRepository = {
          ...budgetsInWork,
          clearAccount: async (userId, spent) => {
            if (when === 'before') {
              interruption();
              await locks.untilWaitingOnLock('for share');
            }
            const cleared = await budgetsInWork.clearAccount(userId, spent);
            if (when === 'after') {
              interruption();
              await locks.untilWaitingOnLock('for share');
            }
            return cleared;
          },
        };
        return work(inWork, templatesInWork, interrupted);
      }),
  };
}

async function newUser(held: readonly Account[]): Promise<UserId> {
  const id = randomUUID() as UserId;
  const added = await users.add(
    { id, email: `${id}@example.com`, name: null, createdAt: NOW },
    { provider: 'test', subject: id },
    { accounts: held, groups: [] },
    DEFAULT_SETTINGS,
  );
  expect(isOk(added)).toBe(true);
  return id;
}

async function saveTemplate(
  userId: UserId,
  title: string,
  debit: Account,
  credit: Account,
): Promise<EntryTemplateId> {
  const id = randomUUID() as EntryTemplateId;
  const template: EntryTemplate = {
    id,
    title,
    memo: '',
    lines: [
      { account: debit.id, side: 'debit', amount: null },
      { account: credit.id, side: 'credit', amount: null },
    ],
    repeat: null,
  };
  expect(isOk(await templates.add(userId, template, 50))).toBe(true);
  return id;
}

async function templateAccounts(userId: UserId): Promise<readonly (string | null)[]> {
  const listed = await templates.list(userId);
  if (!isOk(listed)) throw new Error('the templates were not read');
  return listed.value.flatMap((template) => template.lines.map((line) => line.account));
}

async function postBetween(userId: UserId, debit: Account, credit: Account): Promise<EntryId> {
  const posted = await postEntry(
    { userId },
    {
      entryDate: '2026-09-15',
      title: 'Posted',
      memo: '',
      lines: [
        { account: debit.id, side: 'debit', amount: 1000 as Money },
        { account: credit.id, side: 'credit', amount: 1000 as Money },
      ],
    },
  );
  if (!isOk(posted)) throw new Error('the entry was not posted');
  return posted.value.entry.id;
}

describe('createDeleteAccount against Postgres', () => {
  it('deletes an Account only templates name and clears it from every template line, keeping each template', async () => {
    const cash = account('Cash', 0);
    const wallet = account('Wallet', 1);
    const ada = await newUser([cash, wallet]);
    const graces = account('Wallet', 0);
    const grace = await newUser([graces, account('Cash', 1)]);
    await saveTemplate(ada, 'Lunch', wallet, cash);
    await saveTemplate(ada, 'Dinner', cash, wallet);
    await saveTemplate(grace, 'Lunch', graces, graces);

    const removed = await deleteAccount({ userId: ada }, { id: wallet.id });

    expect(isOk(removed) && removed.value.id).toBe(wallet.id);
    expect(await templateAccounts(ada)).toEqual([null, cash.id, cash.id, null]);
    expect(await templateAccounts(grace)).toEqual([graces.id, graces.id]);
    const chart = await accounts.readChart(ada);
    expect(isOk(chart) && chart.value.accounts.map((each) => each.id)).toEqual([cash.id]);
  });

  it('marks an Account removed when only a hidden pair names it, and clears it from the template lines', async () => {
    const wallet = account('Wallet', 0);
    const sales = account('Sales', 1);
    const ada = await newUser([wallet, sales]);
    const posted = await postBetween(ada, wallet, sales);
    expect(isOk(await deleteEntry({ userId: ada }, posted))).toBe(true);
    await saveTemplate(ada, 'Lunch', wallet, sales);

    const removed = await deleteAccount({ userId: ada }, { id: wallet.id });

    expect(isOk(removed) && removed.value.id).toBe(wallet.id);
    expect(await templateAccounts(ada)).toEqual([null, sales.id]);
    const chart = await accounts.readChart(ada);
    expect(isOk(chart) && chart.value.accounts.map((each) => each.id)).toEqual([sales.id]);
  });

  it('refuses the removal and keeps the template lines while a shown Entry names the Account', async () => {
    const cash = account('Cash', 0);
    const sales = account('Sales', 1);
    const ada = await newUser([cash, sales]);
    await postBetween(ada, cash, sales);
    await saveTemplate(ada, 'Lunch', cash, sales);

    const refused = await deleteAccount({ userId: ada }, { id: cash.id });

    expect(isErr(refused) && refused.error.code).toBe('IN_USE');
    expect(await templateAccounts(ada)).toEqual([cash.id, sales.id]);
  });

  it("answers NOT_FOUND for another User's Account and leaves their template lines", async () => {
    const wallet = account('Wallet', 0);
    const cash = account('Cash', 1);
    const ada = await newUser([account('Own', 0)]);
    const grace = await newUser([wallet, cash]);
    await saveTemplate(grace, 'Lunch', wallet, cash);

    const refused = await deleteAccount({ userId: ada }, { id: wallet.id });

    expect(isErr(refused) && refused.error.code).toBe('NOT_FOUND');
    expect(await templateAccounts(grace)).toEqual([wallet.id, cash.id]);
  });

  for (const [kind, hide] of [
    ['deletes the row of', false],
    ['marks removed', true],
  ] as const) {
    it(`deletes the budgets of every month of an Account it ${kind}, and no other`, async () => {
      const pets = expense('Pets', 0);
      const food = expense('Food', 1);
      const cash = account('Cash', 0);
      const ada = await newUser([pets, food, cash]);
      if (hide) await hideBehindDeletedEntry(ada, pets, cash);
      await saveBudgets(ada, '2026-05', pets);
      await saveBudgets(ada, '2026-06', pets, food);

      const removed = await deleteAccount({ userId: ada }, { id: pets.id });

      expect(isOk(removed)).toBe(true);
      expect(await budgeted(ada, '2026-05')).toEqual([]);
      expect(await budgeted(ada, '2026-06')).toEqual(idsOf(food));
    });
  }

  it('keeps the budgets of an Account whose removal a shown Entry refuses', async () => {
    const pets = expense('Pets', 0);
    const cash = account('Cash', 0);
    const ada = await newUser([pets, cash]);
    await postBetween(ada, pets, cash);
    await saveBudgets(ada, '2026-06', pets);

    const refused = await deleteAccount({ userId: ada }, { id: pets.id });

    expect(isErr(refused) && refused.error.code).toBe('IN_USE');
    expect(await budgeted(ada, '2026-06')).toEqual(idsOf(pets));
  });

  it('keeps the Account, its budgets and its template lines when a removal fails part-way', async () => {
    const pets = expense('Pets', 0);
    const cash = account('Cash', 0);
    const ada = await newUser([pets, cash]);
    await saveBudgets(ada, '2026-06', pets);
    await saveTemplate(ada, 'Lunch', pets, cash);
    const down = domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.');
    const failing = createDeleteAccount({
      accounts,
      unitOfWork: {
        run: (work) =>
          removalUnitOfWork.run((inWork, templatesInWork, budgetsInWork) =>
            work(inWork, templatesInWork, {
              ...budgetsInWork,
              clearAccount: async (userId, spent) => {
                await budgetsInWork.clearAccount(userId, spent);
                return err(down);
              },
            }),
          ),
      },
      now: () => NOW,
    });

    expect(await failing({ userId: ada }, { id: pets.id })).toEqual(err(down));
    expect(await budgeted(ada, '2026-06')).toEqual(idsOf(pets));
    expect(await templateAccounts(ada)).toEqual([pets.id, cash.id]);
    const chart = await accounts.readChart(ada);
    expect(isOk(chart) && chart.value.accounts.map((each) => each.id).toSorted()).toEqual(idsOf(pets, cash));
  });

  for (const [kind, hide] of [
    ['deletes the row of', false],
    ['marks removed', true],
  ] as const) {
    for (const [when, month] of [
      ['before', '2026-06'],
      ['after', '2026-07'],
    ] as const) {
      it(`makes a budget save wait and refuses it while it ${kind} the named Account, ${when} its budgets go`, async () => {
        const pets = expense('Pets', 0);
        const food = expense('Food', 1);
        const cash = account('Cash', 0);
        const ada = await newUser([pets, food, cash]);
        if (hide) await hideBehindDeletedEntry(ada, pets, cash);
        await saveBudgets(ada, '2026-06', pets, food);
        let racing: ReturnType<typeof saveBudget> | undefined;
        const racingDelete = createDeleteAccount({
          accounts,
          unitOfWork: removalInterruptedAtTheBudgets(when, () => {
            racing = saveBudget({ userId: ada }, { month, amounts: [budgetOf(pets), budgetOf(food, 900)] });
          }),
          now: () => NOW,
        });

        const removed = await racingDelete({ userId: ada }, { id: pets.id });
        const saved = await racing;

        expect(isOk(removed)).toBe(true);
        expect(saved !== undefined && isErr(saved) && saved.error.code).toBe('INVALID_INPUT');
        expect(await budgeted(ada, '2026-06')).toEqual(idsOf(food));
        expect(await budgeted(ada, '2026-07')).toEqual([]);
      });
    }
  }
});
