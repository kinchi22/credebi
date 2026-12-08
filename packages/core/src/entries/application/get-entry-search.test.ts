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
import { inMemoryAccounts } from '../../accounts/application/in-memory-accounts';
import { accountNames, type Account } from '../../accounts/domain/account';
import { SIGNED_OUT } from '../../auth/domain/auth-context';
import { makeEntry, type Entry } from '../domain/entry';
import { NO_CRITERIA } from '../domain/search-criteria';
import { type SearchCursor } from '../domain/entry-log';
import { type EntryRepository } from '../ports/entry-repository';
import { createGetEntrySearch } from './get-entry-search';
import { inMemoryEntries } from './in-memory-entries';

const ADA = '01920000-0000-7000-8000-0000000000a1' as UserId;
const GRACE = '01920000-0000-7000-8000-0000000000a2' as UserId;
const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;
const EXPENSES = '01920000-0000-7000-8000-00000000c005' as AccountId;

const account = (id: AccountId, accountType: Account['accountType'], name: string): Account => ({
  id,
  accountType,
  groupId: null,
  name,
  description: null,
  position: 0,
  activeFrom: '2026-01-01',
  activeUntil: null,
});

const CHART = [account(CASH, 'asset', 'Cash'), account(EXPENSES, 'expense', 'Expenses')];

const { accounts, hold } = inMemoryAccounts();
hold(ADA, CHART);
hold(GRACE, CHART);

function entry(n: number, entryDate: string, memo = ''): Entry {
  const made = makeEntry(
    {
      entryDate,
      title: '',
      memo,
      lines: [
        { account: EXPENSES, side: 'debit', amount: 100 as Money },
        { account: CASH, side: 'credit', amount: 100 as Money },
      ],
    },
    {
      id: `01920000-0000-7000-8000-${String(n).padStart(12, '0')}` as EntryId,
      createdAt: new Date(Date.UTC(2026, 8, 1, 0, 0, n)),
      enteredAt: new Date(Date.UTC(2026, 8, 1, 0, 0, n)),
    },
    accountNames(CHART),
  );
  expect(isOk(made), 'test setup built an entry that breaks a rule').toBe(true);
  return isOk(made) ? made.value : ({} as Entry);
}

const cursorOf = (found: Entry | undefined): SearchCursor => ({
  entryDate: found?.entryDate ?? '',
  createdAt: found?.createdAt ?? new Date(0),
  id: found?.id ?? ('' as EntryId),
});

const unreadable: EntryRepository = {
  ...inMemoryEntries().entries,
  search: () => Promise.reject(new Error('The books were read.')),
};

const saveMany = async (entries: EntryRepository, count: number): Promise<readonly Entry[]> => {
  const saved = Array.from({ length: count }, (_, index) =>
    entry(index + 1, `2026-09-${String(1 + Math.floor(index / 40)).padStart(2, '0')}`),
  );
  for (const toSave of saved) {
    await entries.save(ADA, toSave);
  }
  return saved.toReversed();
};

describe('createGetEntrySearch', () => {
  it('refuses a caller who is not signed in without reading any entries', async () => {
    const page = await createGetEntrySearch({ entries: unreadable, accounts })(SIGNED_OUT, NO_CRITERIA);

    expect(!page.ok && page.error.code).toBe('UNAUTHENTICATED');
  });

  it('passes on the failure of the repository as it is', async () => {
    const failure = domainError('NOT_FOUND', 'Gone.');
    const entries: EntryRepository = {
      ...inMemoryEntries().entries,
      search: () => Promise.resolve(err(failure)),
    };

    const page = await createGetEntrySearch({ entries, accounts })({ userId: ADA }, NO_CRITERIA);

    expect(page).toEqual(err(failure));
  });

  it('refuses Search criteria that break a rule without reading any entries', async () => {
    const page = await createGetEntrySearch({ entries: unreadable, accounts })(
      { userId: ADA },
      { from: '2026-09-02', to: '2026-09-01' },
    );

    expect(!page.ok && page.error.code).toBe('INVALID_INPUT');
  });

  it("answers the signed-in User's matching entries in Entry search's order and no one else's", async () => {
    const { entries } = inMemoryEntries();
    const older = entry(1, '2026-09-01', 'rent');
    const newer = entry(2, '2026-09-02', 'rent');
    await entries.save(ADA, older);
    await entries.save(GRACE, entry(3, '2026-09-03', 'rent'));
    await entries.save(ADA, newer);
    await entries.save(ADA, entry(4, '2026-09-04', 'food'));

    const page = await createGetEntrySearch({ entries, accounts })({ userId: ADA }, { memo: 'rent' });

    expect(page).toEqual(ok({ entries: [newer, older], end: 'end' }));
  });

  it('shows the first 50 entries and says that more exist', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 51);

    const page = await createGetEntrySearch({ entries, accounts })({ userId: ADA }, NO_CRITERIA);

    expect(page).toEqual(ok({ entries: newestFirst.slice(0, 50), end: 'more' }));
  });

  it('ends the list when exactly 50 entries match', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 50);

    const page = await createGetEntrySearch({ entries, accounts })({ userId: ADA }, NO_CRITERIA);

    expect(page).toEqual(ok({ entries: newestFirst, end: 'end' }));
  });

  it('continues after the cursor inside one calendar day, repeating and skipping none', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 120);
    const search = createGetEntrySearch({ entries, accounts });

    const second = await search({ userId: ADA }, NO_CRITERIA, { after: cursorOf(newestFirst[49]) });
    const third = await search({ userId: ADA }, NO_CRITERIA, { after: cursorOf(newestFirst[99]) });

    expect(second).toEqual(ok({ entries: newestFirst.slice(50, 100), end: 'more' }));
    expect(third).toEqual(ok({ entries: newestFirst.slice(100), end: 'end' }));
  });

  it('caps the page so the shown total reaches the Search result limit, and says the limit is reached when more match', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 1020);

    const page = await createGetEntrySearch({ entries, accounts })({ userId: ADA }, NO_CRITERIA, {
      after: cursorOf(newestFirst[959]),
      shown: 960,
    });

    expect(page).toEqual(ok({ entries: newestFirst.slice(960, 1000), end: 'limit' }));
  });

  it('ends the list, not the limit, when exactly the Search result limit of entries match', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 1000);

    const page = await createGetEntrySearch({ entries, accounts })({ userId: ADA }, NO_CRITERIA, {
      after: cursorOf(newestFirst[949]),
      shown: 950,
    });

    expect(page).toEqual(ok({ entries: newestFirst.slice(950), end: 'end' }));
  });

  it('reads no entry once the shown count is at the Search result limit', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 1010);

    const page = await createGetEntrySearch({ entries, accounts })({ userId: ADA }, NO_CRITERIA, {
      after: cursorOf(newestFirst[999]),
      shown: 1000,
    });

    expect(page).toEqual(ok({ entries: [], end: 'limit' }));
  });

  it('rereads every entry down to and including the cursor and says more exist', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 120);

    const page = await createGetEntrySearch({ entries, accounts })({ userId: ADA }, NO_CRITERIA, {
      through: cursorOf(newestFirst[74]),
    });

    expect(page).toEqual(ok({ entries: newestFirst.slice(0, 75), end: 'more' }));
  });

  it('rereads to the end when the cursor entry is the oldest match', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 60);

    const page = await createGetEntrySearch({ entries, accounts })({ userId: ADA }, NO_CRITERIA, {
      through: cursorOf(newestFirst[59]),
    });

    expect(page).toEqual(ok({ entries: newestFirst, end: 'end' }));
  });

  describe('entries sharing a calendar day and a created time', () => {
    const tied = (n: number): Entry => ({
      ...entry(n, '2026-09-10'),
      createdAt: new Date('2026-09-10T00:00:00.000Z'),
    });

    it('are ordered by id, latest first, and continue after the cursor by id', async () => {
      const { entries } = inMemoryEntries();
      const sameInstant = [tied(1), tied(2), tied(3), tied(4)];
      const later = entry(5, '2026-09-11');
      const earlier = entry(6, '2026-09-09');
      for (const saved of [...sameInstant, later, earlier]) {
        await entries.save(ADA, saved);
      }
      const search = createGetEntrySearch({ entries, accounts });

      const all = await search({ userId: ADA }, NO_CRITERIA);
      const afterSecond = await search({ userId: ADA }, NO_CRITERIA, { after: cursorOf(sameInstant[2]) });
      const throughSecond = await search({ userId: ADA }, NO_CRITERIA, {
        through: cursorOf(sameInstant[2]),
      });

      expect(all).toEqual(
        ok({
          entries: [later, sameInstant[3], sameInstant[2], sameInstant[1], sameInstant[0], earlier],
          end: 'end',
        }),
      );
      expect(afterSecond).toEqual(
        ok({ entries: [sameInstant[1], sameInstant[0], earlier], end: 'end' }),
      );
      expect(throughSecond).toEqual(ok({ entries: [later, sameInstant[3], sameInstant[2]], end: 'more' }));
    });

    it('continue after a cursor on a later created time of the same day', async () => {
      const { entries } = inMemoryEntries();
      const early = entry(1, '2026-09-10');
      const late = entry(2, '2026-09-10');
      await entries.save(ADA, early);
      await entries.save(ADA, late);

      const page = await createGetEntrySearch({ entries, accounts })({ userId: ADA }, NO_CRITERIA, {
        after: cursorOf(late),
      });

      expect(page).toEqual(ok({ entries: [early], end: 'end' }));
    });
  });
});
