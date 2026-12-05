import { describe, expect, it } from 'vitest';
import {
  domainError,
  err,
  isOk,
  ok,
  type AccountId,
  type EntryId,
  type Money,
  type UserId,
} from '@repo/contracts';
import { SIGNED_OUT } from '../../auth/domain/auth-context';
import { makeEntry, type Entry } from '../domain/entry';
import { makeReversal } from '../domain/reversal';
import { type EntryRepository } from '../ports/entry-repository';
import { createGetEntryLog } from './get-entry-log';
import { inMemoryEntries } from './in-memory-entries';

const ADA = '01920000-0000-7000-8000-0000000000a1' as UserId;
const GRACE = '01920000-0000-7000-8000-0000000000a2' as UserId;
const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;
const EXPENSES = '01920000-0000-7000-8000-00000000c005' as AccountId;
const NAMES = new Map([
  [CASH, { id: CASH, name: 'Cash' }],
  [EXPENSES, { id: EXPENSES, name: 'Expenses' }],
]);

function entry(n: number, enteredAt: string): Entry {
  const made = makeEntry(
    {
      entryDate: '2026-09-15',
      title: '',
      memo: '',
      lines: [
        { account: EXPENSES, side: 'debit', amount: 100 as Money },
        { account: CASH, side: 'credit', amount: 100 as Money },
      ],
    },
    {
      id: `01920000-0000-7000-8000-${String(n).padStart(12, '0')}` as EntryId,
      createdAt: new Date(enteredAt),
      enteredAt: new Date(enteredAt),
    },
    NAMES,
  );
  expect(isOk(made), 'test setup built an entry that breaks a rule').toBe(true);
  return isOk(made) ? made.value : ({} as Entry);
}

const withEntryLog = (entryLog: EntryRepository['entryLog']): EntryRepository => ({
  ...inMemoryEntries().entries,
  entryLog,
});

describe('createGetEntryLog', () => {
  it('refuses a caller who is not signed in without reading any entries', async () => {
    const getEntryLog = createGetEntryLog({
      entries: withEntryLog(() => Promise.reject(new Error('The log was read.'))),
    });

    const log = await getEntryLog(SIGNED_OUT);

    expect(!log.ok && log.error.code).toBe('UNAUTHENTICATED');
  });

  it('answers with the signed-in User entries newest first and no one else', async () => {
    const { entries } = inMemoryEntries();
    const older = entry(1, '2026-09-15T10:00:00.000Z');
    const newer = entry(2, '2026-09-15T11:00:00.000Z');
    await entries.save(ADA, older);
    await entries.save(GRACE, entry(3, '2026-09-15T12:00:00.000Z'));
    await entries.save(ADA, newer);

    const log = await createGetEntryLog({ entries })({ userId: ADA });

    expect(log).toEqual(ok({ entries: [newer, older], end: 'end' }));
  });

  it('answers with an empty log for a User with no entries', async () => {
    const log = await createGetEntryLog({ entries: inMemoryEntries().entries })({ userId: ADA });

    expect(log).toEqual(ok({ entries: [], end: 'end' }));
  });

  it('passes on the failure of the repository as it is', async () => {
    const failure = domainError('NOT_FOUND', 'Gone.');
    const getEntryLog = createGetEntryLog({
      entries: withEntryLog(() => Promise.resolve(err(failure))),
    });

    const log = await getEntryLog({ userId: ADA });

    expect(log).toEqual(err(failure));
  });

  const saveMany = async (entries: EntryRepository, count: number): Promise<readonly Entry[]> => {
    const saved = Array.from({ length: count }, (_, index) =>
      entry(index + 1, new Date(Date.UTC(2026, 8, 1, 0, 0, index)).toISOString()),
    );
    for (const toSave of saved) {
      await entries.save(ADA, toSave);
    }
    return saved.toReversed();
  };

  it('shows the 50 most recent entries first and says that more exist', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 51);

    const log = await createGetEntryLog({ entries })({ userId: ADA });

    expect(log).toEqual(ok({ entries: newestFirst.slice(0, 50), end: 'more' }));
  });

  it('shows the whole log and its end when exactly 50 entries exist', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 50);

    const log = await createGetEntryLog({ entries })({ userId: ADA });

    expect(log).toEqual(ok({ entries: newestFirst, end: 'end' }));
  });

  it('continues after the cursor with no entry repeated or skipped', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 120);
    const getEntryLog = createGetEntryLog({ entries });
    const first = await getEntryLog({ userId: ADA });
    const lastOfFirst = isOk(first) ? first.value.entries.at(-1) : undefined;

    const second = await getEntryLog(
      { userId: ADA },
      { after: { enteredAt: lastOfFirst?.enteredAt ?? new Date(0), id: lastOfFirst?.id ?? ('' as EntryId) } },
    );

    expect(second).toEqual(ok({ entries: newestFirst.slice(50, 100), end: 'more' }));
  });

  it('says it ends when the last page holds fewer entries than a page', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 70);
    const cursor = newestFirst[49];

    const log = await createGetEntryLog({ entries })(
      { userId: ADA },
      { after: { enteredAt: cursor?.enteredAt ?? new Date(0), id: cursor?.id ?? ('' as EntryId) } },
    );

    expect(log).toEqual(ok({ entries: newestFirst.slice(50), end: 'end' }));
  });

  const cursorOf = (logged: Entry | undefined): { enteredAt: Date; id: EntryId } => ({
    enteredAt: logged?.enteredAt ?? new Date(0),
    id: logged?.id ?? ('' as EntryId),
  });

  it('caps the page so that the shown total reaches the Log limit and says the limit is reached when more exist', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 520);

    const log = await createGetEntryLog({ entries })(
      { userId: ADA },
      { after: cursorOf(newestFirst[459]), shown: 460 },
    );

    expect(log).toEqual(ok({ entries: newestFirst.slice(460, 500), end: 'limit' }));
  });

  it('says the log ends, not the limit, when exactly the Log limit of entries exist', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 500);

    const log = await createGetEntryLog({ entries })(
      { userId: ADA },
      { after: cursorOf(newestFirst[449]), shown: 450 },
    );

    expect(log).toEqual(ok({ entries: newestFirst.slice(450), end: 'end' }));
  });

  it('says more exist when a full page ends short of the Log limit', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 520);

    const log = await createGetEntryLog({ entries })(
      { userId: ADA },
      { after: cursorOf(newestFirst[49]), shown: 50 },
    );

    expect(log).toEqual(ok({ entries: newestFirst.slice(50, 100), end: 'more' }));
  });

  it('reads no entry and says the limit is reached when the shown count is at the Log limit and more exist', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 510);

    const log = await createGetEntryLog({ entries })(
      { userId: ADA },
      { after: cursorOf(newestFirst[499]), shown: 500 },
    );

    expect(log).toEqual(ok({ entries: [], end: 'limit' }));
  });

  it('reads no entry and says the log ends when the shown count is at the Log limit and nothing more exists', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 500);

    const log = await createGetEntryLog({ entries })(
      { userId: ADA },
      { after: cursorOf(newestFirst[499]), shown: 500 },
    );

    expect(log).toEqual(ok({ entries: [], end: 'end' }));
  });

  it('reads no entry when the shown count is past the Log limit', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 510);

    const log = await createGetEntryLog({ entries })(
      { userId: ADA },
      { after: cursorOf(newestFirst[499]), shown: 900 },
    );

    expect(log).toEqual(ok({ entries: [], end: 'limit' }));
  });

  describe('reread through a cursor', () => {
    const reverse = async (entries: EntryRepository, original: Entry, n: number): Promise<void> => {
      await entries.saveReversal(
        ADA,
        makeReversal(original, {
          id: `01920000-0000-7000-8000-${String(n).padStart(12, '0')}` as EntryId,
          createdAt: new Date('2026-12-01T00:00:00.000Z'),
          enteredAt: new Date('2026-12-01T00:00:00.000Z'),
        }),
      );
    };
    const through = (logged: Entry | undefined): { through: { enteredAt: Date; id: EntryId } } => ({
      through: { enteredAt: logged?.enteredAt ?? new Date(0), id: logged?.id ?? ('' as EntryId) },
    });

    it('answers every entry down to and including the cursor and says more exist', async () => {
      const { entries } = inMemoryEntries();
      const newestFirst = await saveMany(entries, 120);

      const log = await createGetEntryLog({ entries })({ userId: ADA }, through(newestFirst[74]));

      expect(log).toEqual(ok({ entries: newestFirst.slice(0, 75), end: 'more' }));
    });

    it('puts a posted entry on top', async () => {
      const { entries } = inMemoryEntries();
      const newestFirst = await saveMany(entries, 120);
      const posted = entry(900, '2026-10-01T00:00:00.000Z');
      await entries.save(ADA, posted);

      const log = await createGetEntryLog({ entries })({ userId: ADA }, through(newestFirst[49]));

      expect(log).toEqual(ok({ entries: [posted, ...newestFirst.slice(0, 50)], end: 'more' }));
    });

    it('shows the replacement of a Correction where the entry it replaced was', async () => {
      const { entries } = inMemoryEntries();
      const newestFirst = await saveMany(entries, 120);
      const replaced = newestFirst[10];
      const replacement = entry(901, replaced?.enteredAt.toISOString() ?? '');
      if (replaced !== undefined) {
        await reverse(entries, replaced, 9001);
      }
      await entries.save(ADA, replacement);

      const log = await createGetEntryLog({ entries })({ userId: ADA }, through(newestFirst[49]));

      expect(log).toEqual(
        ok({
          entries: newestFirst.slice(0, 50).map((logged) => (logged === replaced ? replacement : logged)),
          end: 'more',
        }),
      );
    });

    it('leaves out an entry that was reversed', async () => {
      const { entries } = inMemoryEntries();
      const newestFirst = await saveMany(entries, 120);
      const reversed = newestFirst[20];
      if (reversed !== undefined) {
        await reverse(entries, reversed, 9002);
      }

      const log = await createGetEntryLog({ entries })({ userId: ADA }, through(newestFirst[49]));

      expect(log).toEqual(
        ok({ entries: newestFirst.slice(0, 50).filter((logged) => logged !== reversed), end: 'more' }),
      );
    });

    it('still rereads when the cursor entry itself was reversed, by comparing keys', async () => {
      const { entries } = inMemoryEntries();
      const newestFirst = await saveMany(entries, 120);
      const cursor = newestFirst[49];
      if (cursor !== undefined) {
        await reverse(entries, cursor, 9003);
      }

      const log = await createGetEntryLog({ entries })({ userId: ADA }, through(cursor));

      expect(log).toEqual(ok({ entries: newestFirst.slice(0, 49), end: 'more' }));
    });

    it('says the log ends when the cursor entry is the oldest', async () => {
      const { entries } = inMemoryEntries();
      const newestFirst = await saveMany(entries, 60);

      const log = await createGetEntryLog({ entries })({ userId: ADA }, through(newestFirst[59]));

      expect(log).toEqual(ok({ entries: newestFirst, end: 'end' }));
    });

    it('shows no more than the Log limit when a post pushes the oldest shown entry off the end', async () => {
      const { entries } = inMemoryEntries();
      const newestFirst = await saveMany(entries, 510);
      const posted = entry(902, '2026-10-01T00:00:00.000Z');
      await entries.save(ADA, posted);

      const log = await createGetEntryLog({ entries })({ userId: ADA }, through(newestFirst[499]));

      expect(log).toEqual(ok({ entries: [posted, ...newestFirst.slice(0, 499)], end: 'limit' }));
    });

    it('says the log ends, not the limit, when exactly the Log limit of entries exist', async () => {
      const { entries } = inMemoryEntries();
      const newestFirst = await saveMany(entries, 500);

      const log = await createGetEntryLog({ entries })({ userId: ADA }, through(newestFirst[499]));

      expect(log).toEqual(ok({ entries: newestFirst, end: 'end' }));
    });
  });
});
