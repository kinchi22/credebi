import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  isErr,
  isOk,
  type AccountId,
  type EntryTemplateId,
  type Money,
  type UserId,
} from '@repo/contracts';
import { createDatabase, schema } from '@repo/db';
import { type LogFields, type Logger } from '../../logging/ports/logger';
import { checkedTitleAndMemo } from '../../entries/domain/entry';
import { ENTRY_TEMPLATE_LIMIT, type EntryTemplate, type ListedEntryTemplate } from '../domain/entry-template';
import { createPostgresEntryTemplateRepository, postgresEntryTemplatesOn } from './postgres-entry-template-repository';
import { createPostgresLockWatch } from '../../accounts/adapters/postgres-lock-watch';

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

const repository = createPostgresEntryTemplateRepository(databaseUrl, logger);
const dead = createPostgresEntryTemplateRepository(UNREACHABLE_URL, logger);
const { database, close } = createDatabase(databaseUrl);

const locks = createPostgresLockWatch(databaseUrl);

afterAll(() => locks.close());

afterAll(async () => {
  await Promise.all([repository.close(), dead.close(), close()]);
});

const ADA = '01920000-0000-7000-8000-0000000000a1' as UserId;
const GRACE = '01920000-0000-7000-8000-0000000000a2' as UserId;
const ADA_FOOD = '01920000-0000-7000-8000-000000000001' as AccountId;
const ADA_CASH = '01920000-0000-7000-8000-000000000002' as AccountId;
const GRACE_FOOD = '01920000-0000-7000-8000-000000000003' as AccountId;

const idOf = (n: number): EntryTemplateId =>
  `01920000-0000-7000-8000-${String(n + 1000).padStart(12, '0')}` as EntryTemplateId;

const template = (n: number, title: string, amount: number | null = 1000): EntryTemplate => ({
  id: idOf(n),
  title,
  memo: `memo ${title}`,
  lines: [
    { account: ADA_FOOD, side: 'debit', amount: amount === null ? null : (amount as Money) },
    { account: ADA_CASH, side: 'credit', amount: amount === null ? null : (amount as Money) },
  ],
  repeat: null,
});

async function storeAccount(id: AccountId, userId: UserId, name: string): Promise<void> {
  await database.execute(
    sql`insert into accounts (id, user_id, account_type, group_id, name, description, position, active_from, active_until)
        values (${id}, ${userId}, 'asset', null, ${name}, null, 0, '2026-01-01', null)`,
  );
}

beforeEach(async () => {
  await database.execute(sql`truncate table users cascade`);
  for (const [id, email] of [
    [ADA, 'ada@example.com'],
    [GRACE, 'grace@example.com'],
  ]) {
    await database.execute(sql`insert into users (id, email, created_at) values (${id}, ${email}, now())`);
  }
  await storeAccount(ADA_FOOD, ADA, 'Food');
  await storeAccount(ADA_CASH, ADA, 'Cash');
  await storeAccount(GRACE_FOOD, GRACE, 'Food');
  logged.length = 0;
});

type RuleColumns = {
  readonly every: string | null;
  readonly firstDay: string | null;
  readonly monthEnd: boolean | null;
  readonly weekend: string | null;
};

const WHOLE_RULE: RuleColumns = { every: 'month', firstDay: '2026-01-31', monthEnd: true, weekend: 'stay' };

async function refusingConstraint(id: EntryTemplateId, rule: RuleColumns): Promise<string | null> {
  try {
    await database.execute(
      sql`update entry_templates
          set repeat_every = ${rule.every}, repeat_first_day = ${rule.firstDay},
              repeat_month_end = ${rule.monthEnd}, repeat_weekend = ${rule.weekend}
          where id = ${id}`,
    );
    return null;
  } catch (error) {
    return (error as { cause: { constraint: string } }).cause.constraint;
  }
}

async function markRemoved(id: AccountId): Promise<void> {
  await database.execute(
    sql`update accounts set removed_at = now(), group_id = null, position = null where id = ${id}`,
  );
}

type StoredEntry = {
  readonly title: string;
  readonly day: string;
  readonly userId?: UserId;
  readonly reverses?: string;
};

let entriesStored = 0;

async function storeEntry({ title, day, userId = ADA, reverses }: StoredEntry): Promise<string> {
  entriesStored += 1;
  const id = `01920000-0000-7000-8000-${String(entriesStored).padStart(12, 'e')}`;
  const described = checkedTitleAndMemo({ title, memo: '' });
  if (!described.ok) throw new Error(described.error.message);
  await database.insert(schema.entries).values({
    id,
    userId,
    entryDate: day,
    title: described.value.title,
    memo: '',
    createdAt: new Date('2026-12-01T00:00:00Z'),
    reversesEntryId: reverses,
  });
  return id;
}

const MONTHLY = { every: 'month', firstDay: '2026-11-05', monthEnd: false, weekend: 'stay' } as const;

const repeating = (n: number, title: string): EntryTemplate => ({ ...template(n, title), repeat: MONTHLY });

async function listedWithDays(userId: UserId): Promise<readonly ListedEntryTemplate[]> {
  const result = await repository.list(userId);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

async function latestDays(userId: UserId): Promise<readonly (readonly [string, string | null])[]> {
  return (await listedWithDays(userId)).map(({ title, latestEntryDay }) => [title, latestEntryDay] as const);
}

async function listed(userId: UserId): Promise<readonly EntryTemplate[]> {
  return (await listedWithDays(userId)).map(({ id, title, memo, lines, repeat }) => ({ id, title, memo, lines, repeat }));
}

describe('createPostgresEntryTemplateRepository', () => {
  it('lists a User with no template as an empty list', async () => {
    expect(await listed(ADA)).toEqual([]);
  });

  it('adds a template and reads it back whole, its lines in order and a blank amount as none', async () => {
    const added = template(1, 'Lunch', null);

    expect(isOk(await repository.add(ADA, added, ENTRY_TEMPLATE_LIMIT))).toBe(true);

    expect(await listed(ADA)).toEqual([added]);
    expect(logged).toEqual([]);
  });

  it('keeps every line of a template, and the order they were given', async () => {
    const lines: EntryTemplate['lines'] = [
      { account: ADA_CASH, side: 'debit', amount: 9000 as Money },
      { account: ADA_FOOD, side: 'debit', amount: 3500 as Money },
      { account: ADA_CASH, side: 'credit', amount: 12500 as Money },
    ];
    const pay: EntryTemplate = { ...template(1, 'Pay'), lines };

    await repository.add(ADA, pay, ENTRY_TEMPLATE_LIMIT);

    expect(await listed(ADA)).toEqual([pay]);
  });

  it('puts each new template last, however the ids sort', async () => {
    await repository.add(ADA, template(30, 'First'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(20, 'Second'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(10, 'Third'), ENTRY_TEMPLATE_LIMIT);

    expect((await listed(ADA)).map(({ title }) => title)).toEqual(['First', 'Second', 'Third']);
  });

  it('refuses a Title already used, ignoring case, and keeps what was there', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);

    const refused = await repository.add(ADA, template(2, 'LUNCH'), ENTRY_TEMPLATE_LIMIT);

    expect(isErr(refused) && refused.error.code).toBe('NAME_TAKEN');
    expect((await listed(ADA)).map(({ title }) => title)).toEqual(['Lunch']);
  });

  it('leaves no half-saved template behind when the Title is taken', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(2, 'lunch'), ENTRY_TEMPLATE_LIMIT);

    const rows = await database.execute<{ lines: number }>(
      sql`select count(*)::int as lines from entry_template_lines`,
    );
    expect(rows.rows[0]?.lines).toBe(2);
  });

  it('lets two Users keep the same Title', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    const graces: EntryTemplate = {
      ...template(2, 'Lunch'),
      lines: [
        { account: GRACE_FOOD, side: 'debit', amount: 1000 as Money },
        { account: GRACE_FOOD, side: 'credit', amount: 1000 as Money },
      ],
    };

    expect(isOk(await repository.add(GRACE, graces, ENTRY_TEMPLATE_LIMIT))).toBe(true);
  });

  it("never reads another User's templates", async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);

    expect(await listed(GRACE)).toEqual([]);
  });

  it("refuses a line naming another User's Account and stores nothing", async () => {
    const stolen: EntryTemplate = {
      ...template(1, 'Lunch'),
      lines: [
        { account: GRACE_FOOD, side: 'debit', amount: 1000 as Money },
        { account: ADA_CASH, side: 'credit', amount: 1000 as Money },
      ],
    };

    const refused = await repository.add(ADA, stolen, ENTRY_TEMPLATE_LIMIT);

    expect(isErr(refused) && refused.error.code).toBe('INVALID_INPUT');
    expect(await listed(ADA)).toEqual([]);
  });

  it('refuses a line naming an Account marked removed, on add and on replace, and stores nothing new', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    await markRemoved(ADA_CASH);

    const added = await repository.add(ADA, template(2, 'Dinner'), ENTRY_TEMPLATE_LIMIT);
    const replaced = await repository.replace(ADA, template(1, 'Brunch'));

    expect(isErr(added) && added.error.code).toBe('INVALID_INPUT');
    expect(isErr(replaced) && replaced.error.code).toBe('INVALID_INPUT');
    expect(await listed(ADA)).toEqual([template(1, 'Lunch')]);
  });

  it('refuses the save that waited on an Account being removed, so no template names it', async () => {
    const writer = createDatabase(databaseUrl);
    let saving: ReturnType<typeof repository.add> | undefined;

    await writer.database.transaction(async (transaction) => {
      await transaction.execute(sql`select id from accounts where id = ${ADA_CASH} for update`);
      await transaction.execute(sql`update accounts set removed_at = now(), position = null where id = ${ADA_CASH}`);
      saving = repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
      await locks.untilWaitingOnLock('for share');
    });
    await writer.close();

    const refused = await saving;
    expect(refused !== undefined && isErr(refused) && refused.error.code).toBe('INVALID_INPUT');
    expect(await listed(ADA)).toEqual([]);
  });

  it('refuses the save that waited on an Account being deleted', async () => {
    const writer = createDatabase(databaseUrl);
    let saving: ReturnType<typeof repository.add> | undefined;

    await writer.database.transaction(async (transaction) => {
      await transaction.execute(sql`select id from accounts where id = ${ADA_CASH} for update`);
      await transaction.execute(sql`delete from accounts where id = ${ADA_CASH}`);
      saving = repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
      await locks.untilWaitingOnLock('for share');
    });
    await writer.close();

    const refused = await saving;
    expect(refused !== undefined && isErr(refused) && refused.error.code).toBe('INVALID_INPUT');
    expect(await listed(ADA)).toEqual([]);
  });

  it('refuses the replace that waited on an Account being removed, keeping the template as it was', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    const writer = createDatabase(databaseUrl);
    let saving: ReturnType<typeof repository.replace> | undefined;

    await writer.database.transaction(async (transaction) => {
      await transaction.execute(sql`select id from accounts where id = ${ADA_CASH} for update`);
      await transaction.execute(sql`update accounts set removed_at = now(), position = null where id = ${ADA_CASH}`);
      saving = repository.replace(ADA, template(1, 'Brunch'));
      await locks.untilWaitingOnLock('for share');
    });
    await writer.close();

    const refused = await saving;
    expect(refused !== undefined && isErr(refused) && refused.error.code).toBe('INVALID_INPUT');
    expect(await listed(ADA)).toEqual([template(1, 'Lunch')]);
  });

  it("clears an Account from the User's own template lines and no other User's", async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);

    expect(isOk(await repository.clearAccount(GRACE, ADA_CASH))).toBe(true);
    expect(await listed(ADA)).toEqual([template(1, 'Lunch')]);

    expect(isOk(await repository.clearAccount(ADA, ADA_CASH))).toBe(true);
    const [kept] = await listed(ADA);
    expect(kept?.lines.map((line) => line.account)).toEqual([ADA_FOOD, null]);
  });

  it('answers a dependency failure and logs it when clearing an Account cannot reach the database', async () => {
    const failed = await dead.clearAccount(ADA, ADA_CASH);

    expect(isErr(failed) && failed.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields['event'])).toEqual(['entry_templates.clear_account_failed']);
  });

  it('refuses the template past the limit, keeping the ones it has', async () => {
    for (let n = 0; n < 3; n += 1) {
      await repository.add(ADA, template(n, `Title ${String(n)}`), 3);
    }

    const refused = await repository.add(ADA, template(9, 'One too many'), 3);

    expect(isErr(refused) && refused.error.code).toBe('LIMIT_REACHED');
    expect(await listed(ADA)).toHaveLength(3);
  });

  it('lets only the saves that fit through when several arrive at the same moment', async () => {
    const limit = ENTRY_TEMPLATE_LIMIT;
    for (let n = 0; n < limit - 2; n += 1) {
      await repository.add(ADA, template(n, `Title ${String(n)}`), limit);
    }

    const results = await Promise.all(
      Array.from({ length: 8 }, (_, n) => repository.add(ADA, template(100 + n, `Racing ${String(n)}`), limit)),
    );

    expect(results.filter(isOk)).toHaveLength(2);
    expect(results.filter(isErr).map((result) => result.error.code)).toEqual(Array(6).fill('LIMIT_REACHED'));
    expect(await listed(ADA)).toHaveLength(limit);
  });

  it('lets only one of two saves of the same Title through when they arrive at the same moment', async () => {
    const results = await Promise.all([
      repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT),
      repository.add(ADA, template(2, 'lunch'), ENTRY_TEMPLATE_LIMIT),
    ]);

    expect(results.filter(isOk)).toHaveLength(1);
    expect(results.filter(isErr).map((result) => result.error.code)).toEqual(['NAME_TAKEN']);
    expect(await listed(ADA)).toHaveLength(1);
  });

  it('reads a line whose Account was deleted as having none', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);

    await database.execute(sql`delete from accounts where id = ${ADA_FOOD}`);

    expect((await listed(ADA))[0]?.lines.map((line) => line.account)).toEqual([null, ADA_CASH]);
  });

  it('replaces a template whole in its place, its lines in the order given, a blank amount as none', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(2, 'Dinner'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(3, 'Snack'), ENTRY_TEMPLATE_LIMIT);
    const changed: EntryTemplate = {
      id: idOf(2),
      title: 'Supper',
      memo: 'changed',
      lines: [
        { account: ADA_CASH, side: 'credit', amount: null },
        { account: ADA_FOOD, side: 'debit', amount: null },
        { account: ADA_CASH, side: 'debit', amount: null },
      ],
      repeat: null,
    };

    expect(isOk(await repository.replace(ADA, changed))).toBe(true);

    expect(await listed(ADA)).toEqual([template(1, 'Lunch'), changed, template(3, 'Snack')]);
  });

  it('saves a rule whole, changes it with the template and drops it, the place in the order kept', async () => {
    const rule = { every: 'month', firstDay: '2026-11-30', monthEnd: true, weekend: 'before' } as const;
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, { ...template(2, 'Rent'), repeat: rule }, ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(3, 'Snack'), ENTRY_TEMPLATE_LIMIT);
    expect(await listed(ADA)).toEqual([
      template(1, 'Lunch'),
      { ...template(2, 'Rent'), repeat: rule },
      template(3, 'Snack'),
    ]);

    const changed = { every: 'year', firstDay: '2027-03-02', monthEnd: false, weekend: 'after' } as const;
    expect(isOk(await repository.replace(ADA, { ...template(2, 'Rent'), repeat: changed }))).toBe(true);
    expect((await listed(ADA)).map(({ repeat }) => repeat)).toEqual([null, changed, null]);

    expect(isOk(await repository.replace(ADA, template(2, 'Rent')))).toBe(true);
    expect(await listed(ADA)).toEqual([template(1, 'Lunch'), template(2, 'Rent'), template(3, 'Snack')]);
  });

  it('lets a template keep its Title or change its case, and refuses another template\'s Title', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(2, 'Dinner'), ENTRY_TEMPLATE_LIMIT);

    expect(isOk(await repository.replace(ADA, template(1, 'Lunch', 5)))).toBe(true);
    expect(isOk(await repository.replace(ADA, template(1, 'LUNCH', 6)))).toBe(true);
    const refused = await repository.replace(ADA, template(2, 'lunch'));

    expect(isErr(refused) && refused.error.code).toBe('NAME_TAKEN');
    expect((await listed(ADA)).map(({ title }) => title)).toEqual(['LUNCH', 'Dinner']);
  });

  it('keeps the old lines when a replacement is refused', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(2, 'Dinner'), ENTRY_TEMPLATE_LIMIT);
    const stolen: EntryTemplate = {
      ...template(1, 'Lunch'),
      lines: [
        { account: GRACE_FOOD, side: 'debit', amount: 1000 as Money },
        { account: ADA_CASH, side: 'credit', amount: 1000 as Money },
      ],
    };

    const foreign = await repository.replace(ADA, stolen);
    const taken = await repository.replace(ADA, { ...template(1, 'dinner', 9) });

    expect(isErr(foreign) && foreign.error.code).toBe('INVALID_INPUT');
    expect(isErr(taken) && taken.error.code).toBe('NAME_TAKEN');
    expect(await listed(ADA)).toEqual([template(1, 'Lunch'), template(2, 'Dinner')]);
  });

  it('keeps a line whose Account has ended when the template is replaced', async () => {
    await database.execute(sql`update accounts set active_until = '2026-02-01' where id = ${ADA_FOOD}`);
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);

    await repository.replace(ADA, template(1, 'Lunch', 42));

    expect(await listed(ADA)).toEqual([template(1, 'Lunch', 42)]);
  });

  it('answers NOT_FOUND when replacing a template that is gone, or another User\'s, and changes nothing', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    const grace: EntryTemplate = {
      ...template(1, 'Hijacked'),
      lines: [
        { account: GRACE_FOOD, side: 'debit', amount: 1000 as Money },
        { account: GRACE_FOOD, side: 'credit', amount: 1000 as Money },
      ],
    };

    const gone = await repository.replace(ADA, template(9, 'Nothing'));
    const others = await repository.replace(GRACE, grace);

    expect(isErr(gone) && gone.error.code).toBe('NOT_FOUND');
    expect(isErr(others) && others.error.code).toBe('NOT_FOUND');
    expect(await listed(ADA)).toEqual([template(1, 'Lunch')]);
    expect(await listed(GRACE)).toEqual([]);
  });

  it('leaves one whole template, with no stray lines, when several edits of it arrive at the same moment', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    const longer: EntryTemplate = {
      ...template(1, 'Brunch', 300),
      lines: [
        ...template(1, 'Brunch', 300).lines,
        { account: ADA_FOOD, side: 'debit', amount: 100 as Money },
        { account: ADA_CASH, side: 'credit', amount: 100 as Money },
      ],
    };

    const results = await Promise.all(
      Array.from({ length: 6 }, (_, n) =>
        repository.replace(ADA, n % 2 === 0 ? longer : template(1, 'Lunch', 500)),
      ),
    );

    expect(results.every(isOk)).toBe(true);
    const [stored] = await listed(ADA);
    expect([longer, template(1, 'Lunch', 500)]).toContainEqual(stored);
    const rows = await database.execute<{ lines: number }>(
      sql`select count(*)::int as lines from entry_template_lines`,
    );
    expect(rows.rows[0]?.lines).toBe(stored?.lines.length);
  });

  it('refuses the edit as taken when another save of that Title arrives at the same moment', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(2, 'Dinner'), ENTRY_TEMPLATE_LIMIT);

    const results = await Promise.all([
      repository.replace(ADA, template(1, 'Supper')),
      repository.replace(ADA, template(2, 'supper')),
      repository.add(ADA, template(3, 'SUPPER'), ENTRY_TEMPLATE_LIMIT),
    ]);

    expect(results.filter(isOk)).toHaveLength(1);
    expect(results.filter(isErr).map((result) => result.error.code)).toEqual(['NAME_TAKEN', 'NAME_TAKEN']);
    const titles = (await listed(ADA)).map(({ title }) => title.toLowerCase());
    expect(titles.filter((title) => title === 'supper')).toHaveLength(1);
  });

  it('deletes a template with its lines and leaves the others in order', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(2, 'Dinner'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(3, 'Snack'), ENTRY_TEMPLATE_LIMIT);

    expect(isOk(await repository.remove(ADA, idOf(2)))).toBe(true);

    expect((await listed(ADA)).map(({ title }) => title)).toEqual(['Lunch', 'Snack']);
    const rows = await database.execute<{ lines: number }>(
      sql`select count(*)::int as lines from entry_template_lines`,
    );
    expect(rows.rows[0]?.lines).toBe(4);
  });

  it('answers NOT_FOUND when deleting a template that is gone, and never deletes another User\'s', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);

    const gone = await repository.remove(ADA, idOf(9));
    const others = await repository.remove(GRACE, idOf(1));

    expect(isErr(gone) && gone.error.code).toBe('NOT_FOUND');
    expect(isErr(others) && others.error.code).toBe('NOT_FOUND');
    expect(await listed(ADA)).toEqual([template(1, 'Lunch')]);
  });

  it('frees a deleted template\'s Title and a place under the limit', async () => {
    await repository.add(ADA, template(1, 'Lunch'), 1);
    await repository.remove(ADA, idOf(1));

    expect(isOk(await repository.add(ADA, template(2, 'lunch'), 1))).toBe(true);
  });

  it('moves a template before another, whichever way it travels, and stores the order', async () => {
    for (const [n, title] of [[1, 'Lunch'], [2, 'Dinner'], [3, 'Snack'], [4, 'Tea']] as const) {
      await repository.add(ADA, template(n, title), ENTRY_TEMPLATE_LIMIT);
    }
    const order = async (): Promise<string[]> => (await listed(ADA)).map(({ title }) => title);

    expect(isOk(await repository.move(ADA, { id: idOf(4), before: idOf(2) }))).toBe(true);
    expect(await order()).toEqual(['Lunch', 'Tea', 'Dinner', 'Snack']);

    expect(isOk(await repository.move(ADA, { id: idOf(1), before: idOf(3) }))).toBe(true);
    expect(await order()).toEqual(['Tea', 'Dinner', 'Lunch', 'Snack']);

    expect(isOk(await repository.move(ADA, { id: idOf(4), before: null }))).toBe(true);
    expect(await order()).toEqual(['Dinner', 'Lunch', 'Snack', 'Tea']);

    expect(isOk(await repository.move(ADA, { id: idOf(3), before: idOf(2) }))).toBe(true);
    expect(await order()).toEqual(['Snack', 'Dinner', 'Lunch', 'Tea']);
  });

  it('moves a template whose line has no Account, keeping that line as it is', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(2, 'Dinner'), ENTRY_TEMPLATE_LIMIT);
    await database.execute(sql`delete from accounts where id = ${ADA_FOOD}`);

    expect(isOk(await repository.move(ADA, { id: idOf(2), before: idOf(1) }))).toBe(true);

    const [first, second] = await listed(ADA);
    expect([first?.title, second?.title]).toEqual(['Dinner', 'Lunch']);
    expect(first?.lines.map((line) => line.account)).toEqual([null, ADA_CASH]);
    expect(second?.lines.map((line) => line.account)).toEqual([null, ADA_CASH]);
  });

  it('moves inside a transaction someone else opened, and leaves nothing if that transaction is undone', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(2, 'Dinner'), ENTRY_TEMPLATE_LIMIT);
    const outer = createDatabase(databaseUrl);
    const moved: boolean[] = [];

    await outer.database
      .transaction(async (transaction) => {
        const inside = postgresEntryTemplatesOn(transaction, logger);
        moved.push(isOk(await inside.move(ADA, { id: idOf(2), before: idOf(1) })));
        throw new Error('undo');
      })
      .catch(() => undefined);
    await outer.close();

    expect(moved).toEqual([true]);
    expect((await listed(ADA)).map(({ title }) => title)).toEqual(['Lunch', 'Dinner']);
  });

  it('keeps a moved order, lines included, and puts the next added template after it', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(2, 'Dinner', null), ENTRY_TEMPLATE_LIMIT);
    await repository.move(ADA, { id: idOf(2), before: idOf(1) });

    await repository.add(ADA, template(3, 'Snack'), ENTRY_TEMPLATE_LIMIT);

    expect(await listed(ADA)).toEqual([template(2, 'Dinner', null), template(1, 'Lunch'), template(3, 'Snack')]);
  });

  it('leaves the order alone when a template goes before itself', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(2, 'Dinner'), ENTRY_TEMPLATE_LIMIT);

    expect(isOk(await repository.move(ADA, { id: idOf(2), before: idOf(2) }))).toBe(true);

    expect((await listed(ADA)).map(({ title }) => title)).toEqual(['Lunch', 'Dinner']);
  });

  it('answers NOT_FOUND for a template that is gone or a neighbour that is gone, and changes nothing', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(2, 'Dinner'), ENTRY_TEMPLATE_LIMIT);

    const gone = await repository.move(ADA, { id: idOf(9), before: idOf(1) });
    const neighbour = await repository.move(ADA, { id: idOf(2), before: idOf(9) });

    expect(isErr(gone) && gone.error.code).toBe('NOT_FOUND');
    expect(isErr(neighbour) && neighbour.error.code).toBe('NOT_FOUND');
    expect((await listed(ADA)).map(({ title }) => title)).toEqual(['Lunch', 'Dinner']);
  });

  it('never moves, or moves before, another User\'s template', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(2, 'Dinner'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(GRACE, { ...template(3, 'Tea'), lines: [
      { account: GRACE_FOOD, side: 'debit', amount: 1000 as Money },
      { account: GRACE_FOOD, side: 'credit', amount: 1000 as Money },
    ] }, ENTRY_TEMPLATE_LIMIT);

    const others = await repository.move(GRACE, { id: idOf(1), before: null });
    const across = await repository.move(ADA, { id: idOf(2), before: idOf(3) });

    expect(isErr(others) && others.error.code).toBe('NOT_FOUND');
    expect(isErr(across) && across.error.code).toBe('NOT_FOUND');
    expect((await listed(ADA)).map(({ title }) => title)).toEqual(['Lunch', 'Dinner']);
    expect((await listed(GRACE)).map(({ title }) => title)).toEqual(['Tea']);
  });

  it('settles on one whole order when two moves race', async () => {
    for (const [n, title] of [[1, 'Lunch'], [2, 'Dinner'], [3, 'Snack']] as const) {
      await repository.add(ADA, template(n, title), ENTRY_TEMPLATE_LIMIT);
    }

    const results = await Promise.all([
      repository.move(ADA, { id: idOf(3), before: idOf(1) }),
      repository.move(ADA, { id: idOf(1), before: null }),
    ]);

    expect(results.every(isOk)).toBe(true);
    const order = (await listed(ADA)).map(({ title }) => title);
    expect([...order].sort()).toEqual(['Dinner', 'Lunch', 'Snack']);
    expect(['Snack,Dinner,Lunch', 'Dinner,Snack,Lunch']).toContain(order.join(','));
  });

  it('keeps a moved order whole when a move races an add', async () => {
    for (const [n, title] of [[1, 'Lunch'], [2, 'Dinner'], [3, 'Snack']] as const) {
      await repository.add(ADA, template(n, title), ENTRY_TEMPLATE_LIMIT);
    }

    const results = await Promise.all([
      repository.move(ADA, { id: idOf(3), before: idOf(1) }),
      repository.add(ADA, template(4, 'Tea'), ENTRY_TEMPLATE_LIMIT),
    ]);

    expect(results.every(isOk)).toBe(true);
    const order = (await listed(ADA)).map(({ title }) => title);
    expect(order).toHaveLength(4);
    expect(order.indexOf('Snack')).toBeLessThan(order.indexOf('Lunch'));
    expect(order.indexOf('Lunch')).toBeLessThan(order.indexOf('Dinner'));
  });

  it('keeps the others in their moved order when a move races the delete of one of them', async () => {
    for (const [n, title] of [[1, 'Lunch'], [2, 'Dinner'], [3, 'Snack']] as const) {
      await repository.add(ADA, template(n, title), ENTRY_TEMPLATE_LIMIT);
    }

    const results = await Promise.all([
      repository.move(ADA, { id: idOf(3), before: idOf(1) }),
      repository.remove(ADA, idOf(2)),
    ]);

    expect(results.every(isOk)).toBe(true);
    expect((await listed(ADA)).map(({ title }) => title)).toEqual(['Snack', 'Lunch']);
  });

  it('stores a template with no rule unless one is given', async () => {
    await repository.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);

    const rows = await database.execute(
      sql`select repeat_every, repeat_first_day, repeat_month_end, repeat_weekend from entry_templates`,
    );
    expect(rows.rows).toEqual([
      { repeat_every: null, repeat_first_day: null, repeat_month_end: null, repeat_weekend: null },
    ]);
  });

  it.each(
    ['month', 'year'].flatMap((every) =>
      ['stay', 'before', 'after'].map((weekend) => ({ ...WHOLE_RULE, every, weekend })),
    ),
  )('takes a whole rule repeating every $every, weekend $weekend', async (rule) => {
    await repository.add(ADA, template(1, 'Rent'), ENTRY_TEMPLATE_LIMIT);

    expect(await refusingConstraint(idOf(1), rule)).toBeNull();
  });

  it.each(['every', 'firstDay', 'monthEnd', 'weekend'] as const)('refuses a rule missing only %s', async (column) => {
    await repository.add(ADA, template(1, 'Rent'), ENTRY_TEMPLATE_LIMIT);

    const refused = await refusingConstraint(idOf(1), { ...WHOLE_RULE, [column]: null });

    expect(refused).toBe('entry_templates_repeat_whole');
  });

  it.each(['every', 'firstDay', 'monthEnd', 'weekend'] as const)('refuses a rule holding only %s', async (column) => {
    await repository.add(ADA, template(1, 'Rent'), ENTRY_TEMPLATE_LIMIT);
    const none: RuleColumns = { every: null, firstDay: null, monthEnd: null, weekend: null };

    const refused = await refusingConstraint(idOf(1), { ...none, [column]: WHOLE_RULE[column] });

    expect(refused).toBe('entry_templates_repeat_whole');
  });

  it('refuses a period it does not know', async () => {
    await repository.add(ADA, template(1, 'Rent'), ENTRY_TEMPLATE_LIMIT);

    const refused = await refusingConstraint(idOf(1), { ...WHOLE_RULE, every: 'week' });

    expect(refused).toBe('entry_templates_repeat_every_known');
  });

  it('refuses a weekend choice it does not know', async () => {
    await repository.add(ADA, template(1, 'Rent'), ENTRY_TEMPLATE_LIMIT);

    const refused = await refusingConstraint(idOf(1), { ...WHOLE_RULE, weekend: 'skip' });

    expect(refused).toBe('entry_templates_repeat_weekend_known');
  });

  it('answers a dependency failure and logs it when the database cannot be reached', async () => {
    const read = await dead.list(ADA);
    const added = await dead.add(ADA, template(1, 'Lunch'), ENTRY_TEMPLATE_LIMIT);
    const replaced = await dead.replace(ADA, template(1, 'Lunch'));
    const moved = await dead.move(ADA, { id: idOf(1), before: null });
    const removed = await dead.remove(ADA, idOf(1));

    expect(isErr(read) && read.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(isErr(added) && added.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(isErr(replaced) && replaced.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(isErr(moved) && moved.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(isErr(removed) && removed.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields['event'])).toEqual([
      'entry_templates.read_failed',
      'entry_templates.add_failed',
      'entry_templates.replace_failed',
      'entry_templates.move_failed',
      'entry_templates.remove_failed',
    ]);
  });

  it('answers the day of the latest-dated Entry with the Title of each template that repeats, and none otherwise', async () => {
    await repository.add(ADA, repeating(1, 'Rent'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, repeating(2, 'Phone'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, repeating(3, 'Gym'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(ADA, template(4, 'Groceries'), ENTRY_TEMPLATE_LIMIT);
    await storeEntry({ title: 'Rent', day: '2026-11-05' });
    await storeEntry({ title: 'Rent', day: '2026-10-05' });
    await storeEntry({ title: 'Phone', day: '2026-09-01' });
    await storeEntry({ title: 'Gym fee', day: '2026-11-01' });
    await storeEntry({ title: 'Groceries', day: '2026-11-01' });

    expect(await latestDays(ADA)).toEqual([
      ['Rent', '2026-11-05'],
      ['Phone', '2026-09-01'],
      ['Gym', null],
      ['Groceries', null],
    ]);
  });

  it('matches a Title ignoring case and the spaces around it', async () => {
    await repository.add(ADA, repeating(1, 'Rent'), ENTRY_TEMPLATE_LIMIT);
    await storeEntry({ title: '  rENT  ', day: '2026-11-05' });

    expect(await latestDays(ADA)).toEqual([['Rent', '2026-11-05']]);
  });

  it('counts neither a Reversal nor the Entry it reverses', async () => {
    await repository.add(ADA, repeating(1, 'Rent'), ENTRY_TEMPLATE_LIMIT);
    await storeEntry({ title: 'Rent', day: '2026-10-05' });
    const deleted = await storeEntry({ title: 'Rent', day: '2026-11-05' });
    await storeEntry({ title: 'Rent', day: '2026-12-05', reverses: deleted });

    expect(await latestDays(ADA)).toEqual([['Rent', '2026-10-05']]);
  });

  it('counts the replacement of a Correction, not the Entry it corrected', async () => {
    await repository.add(ADA, repeating(1, 'Rent'), ENTRY_TEMPLATE_LIMIT);
    const corrected = await storeEntry({ title: 'Rent', day: '2026-11-05' });
    await storeEntry({ title: 'Rent', day: '2026-11-05', reverses: corrected });
    await storeEntry({ title: 'Rent', day: '2026-10-07' });

    expect(await latestDays(ADA)).toEqual([['Rent', '2026-10-07']]);
  });

  it('counts an Entry dated in the future', async () => {
    await repository.add(ADA, repeating(1, 'Rent'), ENTRY_TEMPLATE_LIMIT);
    await storeEntry({ title: 'Rent', day: '2999-01-02' });

    expect(await latestDays(ADA)).toEqual([['Rent', '2999-01-02']]);
  });

  it("never counts another User's Entries", async () => {
    await repository.add(ADA, repeating(1, 'Rent'), ENTRY_TEMPLATE_LIMIT);
    await repository.add(GRACE, { ...repeating(2, 'Rent'), lines: [] }, ENTRY_TEMPLATE_LIMIT);
    await storeEntry({ title: 'Rent', day: '2026-11-05', userId: GRACE });

    expect(await latestDays(ADA)).toEqual([['Rent', null]]);
  });
});
