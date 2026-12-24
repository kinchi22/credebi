import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { isErr, ok, type AccountId, type Money, type UserId } from '@repo/contracts';
import { createDatabase } from '@repo/db';
import { type LogFields, type Logger } from '../../logging/ports/logger';
import { createPostgresBudgetRepository } from './postgres-budget-repository';

const databaseUrl = process.env['TEST_DATABASE_URL'];
if (databaseUrl === undefined) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Run integration tests with `pnpm test:integration`, ' +
      'which starts the Postgres container this suite needs.',
  );
}

const UNREACHABLE_URL = 'postgresql://absent:absent@127.0.0.1:1/absent';

const logged: LogFields[] = [];
const logger: Logger = {
  error: (fields) => {
    logged.push(fields);
  },
  warn: (fields) => {
    logged.push(fields);
  },
};

const repository = createPostgresBudgetRepository(databaseUrl, logger);
const dead = createPostgresBudgetRepository(UNREACHABLE_URL, logger);
const { database, close } = createDatabase(databaseUrl);

afterAll(async () => {
  await Promise.all([repository.close(), dead.close(), close()]);
});

const ADA = '01920000-0000-7000-8000-0000000000a1' as UserId;
const GRACE = '01920000-0000-7000-8000-0000000000a2' as UserId;
const ADA_FOOD = '01920000-0000-7000-8000-00000000c001' as AccountId;
const ADA_BUS = '01920000-0000-7000-8000-00000000c002' as AccountId;
const GRACE_FOOD = '01920000-0000-7000-8000-00000000c003' as AccountId;

const budget = (account: AccountId, amount: number) => ({ account, amount: amount as Money });

beforeEach(async () => {
  await database.execute(sql`truncate table users, accounts, budgets cascade`);
  for (const [id, email] of [
    [ADA, 'ada@example.com'],
    [GRACE, 'grace@example.com'],
  ]) {
    await database.execute(sql`insert into users (id, email, created_at) values (${id}, ${email}, now())`);
  }
  for (const [id, owner, name, position] of [
    [ADA_FOOD, ADA, 'Food', 0],
    [ADA_BUS, ADA, 'Bus', 1],
    [GRACE_FOOD, GRACE, 'Food', 0],
  ] as const) {
    await database.execute(
      sql`insert into accounts (id, user_id, account_type, name, position, active_from) values (${id}, ${owner}, 'expense', ${name}, ${position}, '2026-01-01')`,
    );
  }
  logged.length = 0;
});

describe('createPostgresBudgetRepository', () => {
  it('reads none for a month nobody planned', async () => {
    expect(await repository.readMonth(ADA, '2026-06')).toEqual(ok([]));
  });

  it('reads back the month it saved, and no other', async () => {
    expect(await repository.replaceMonth(ADA, '2026-06', [budget(ADA_BUS, 80), budget(ADA_FOOD, 350000)])).toEqual(
      ok(undefined),
    );

    expect(await repository.readMonth(ADA, '2026-06')).toEqual(
      ok([budget(ADA_FOOD, 350000), budget(ADA_BUS, 80)]),
    );
    expect(await repository.readMonth(ADA, '2026-07')).toEqual(ok([]));
  });

  it.each(['0001-01', '9999-12'])('keeps %s, at an end of the calendar', async (month) => {
    await repository.replaceMonth(ADA, month, [budget(ADA_FOOD, 3)]);

    expect(await repository.readMonth(ADA, month)).toEqual(ok([budget(ADA_FOOD, 3)]));
  });

  it('replaces the month whole, leaving other months', async () => {
    await repository.replaceMonth(ADA, '2026-05', [budget(ADA_FOOD, 5)]);
    await repository.replaceMonth(ADA, '2026-06', [budget(ADA_FOOD, 10), budget(ADA_BUS, 20)]);

    await repository.replaceMonth(ADA, '2026-06', [budget(ADA_BUS, 30)]);

    expect(await repository.readMonth(ADA, '2026-06')).toEqual(ok([budget(ADA_BUS, 30)]));
    expect(await repository.readMonth(ADA, '2026-05')).toEqual(ok([budget(ADA_FOOD, 5)]));

    await repository.replaceMonth(ADA, '2026-06', []);

    expect(await repository.readMonth(ADA, '2026-06')).toEqual(ok([]));
  });

  it('keeps one whole save when two of one month run at once', async () => {
    const first = [budget(ADA_FOOD, 1)];
    const second = [budget(ADA_BUS, 2)];

    for (let round = 0; round < 10; round += 1) {
      const saved = await Promise.all([
        repository.replaceMonth(ADA, '2026-06', first),
        repository.replaceMonth(ADA, '2026-06', second),
      ]);

      expect(saved).toEqual([ok(undefined), ok(undefined)]);
      const held = await repository.readMonth(ADA, '2026-06');
      expect([ok(first), ok(second)]).toContainEqual(held);
    }
  });

  it('writes nothing of a save the database refuses', async () => {
    await repository.replaceMonth(ADA, '2026-06', [budget(ADA_FOOD, 10)]);

    const refused = await repository.replaceMonth(ADA, '2026-06', [budget(ADA_BUS, 0)]);

    expect(isErr(refused) && refused.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(await repository.readMonth(ADA, '2026-06')).toEqual(ok([budget(ADA_FOOD, 10)]));
    expect(logged).toMatchObject([{ event: 'budgets.save_failed' }]);
  });

  it.each([
    ["another User's", GRACE_FOOD],
    ['a removed', ADA_BUS],
  ])('writes nothing of a save naming %s Account', async (_, unheldAccount) => {
    await repository.replaceMonth(ADA, '2026-06', [budget(ADA_FOOD, 10)]);
    await database.execute(sql`update accounts set removed_at = now(), position = null where id = ${ADA_BUS}`);

    const refused = await repository.replaceMonth(ADA, '2026-06', [budget(ADA_FOOD, 1), budget(unheldAccount, 2)]);

    expect(isErr(refused) && refused.error.code).toBe('INVALID_INPUT');
    expect(await repository.readMonth(ADA, '2026-06')).toEqual(ok([budget(ADA_FOOD, 10)]));
  });

  it("clears an Account of every month, and only as that User's", async () => {
    await repository.replaceMonth(ADA, '2026-05', [budget(ADA_FOOD, 5)]);
    await repository.replaceMonth(ADA, '2026-06', [budget(ADA_FOOD, 10), budget(ADA_BUS, 20)]);

    expect(await repository.clearAccount(GRACE, ADA_FOOD)).toEqual(ok(undefined));
    expect(await repository.readMonth(ADA, '2026-05')).toEqual(ok([budget(ADA_FOOD, 5)]));

    expect(await repository.clearAccount(ADA, ADA_FOOD)).toEqual(ok(undefined));
    expect(await repository.readMonth(ADA, '2026-05')).toEqual(ok([]));
    expect(await repository.readMonth(ADA, '2026-06')).toEqual(ok([budget(ADA_BUS, 20)]));
  });

  it("keeps each User's budgets to that User", async () => {
    await repository.replaceMonth(GRACE, '2026-06', [budget(GRACE_FOOD, 7)]);
    await repository.replaceMonth(ADA, '2026-06', [budget(ADA_FOOD, 9)]);
    await repository.replaceMonth(ADA, '2026-06', []);

    expect(await repository.readMonth(GRACE, '2026-06')).toEqual(ok([budget(GRACE_FOOD, 7)]));
    expect(await repository.readMonth(ADA, '2026-06')).toEqual(ok([]));
  });

  it('reports an unreachable database as a result on every path, never by throwing', async () => {
    const read = await dead.readMonth(ADA, '2026-06');
    const saved = await dead.replaceMonth(ADA, '2026-06', []);

    expect(isErr(read) && read.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(isErr(saved) && saved.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    const cleared = await dead.clearAccount(ADA, ADA_FOOD);

    expect(isErr(cleared) && cleared.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged).toMatchObject([
      { event: 'budgets.read_failed' },
      { event: 'budgets.save_failed' },
      { event: 'budgets.clear_account_failed' },
    ]);
  });
});
