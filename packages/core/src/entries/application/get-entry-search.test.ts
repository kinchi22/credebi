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
  fixed: false,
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
  enteredAt: found?.enteredAt ?? new Date(0),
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

    expect(page).toEqual(ok({ entries: [newer, older], end: 'end', matchCount: 2 }));
  });

  it('shows the first 50 entries and says that more exist', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 51);

    const page = await createGetEntrySearch({ entries, accounts })({ userId: ADA }, NO_CRITERIA);

    expect(page).toEqual(ok({ entries: newestFirst.slice(0, 50), end: 'more', matchCount: 51 }));
  });

  it('ends the list when exactly 50 entries match', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 50);

    const page = await createGetEntrySearch({ entries, accounts })({ userId: ADA }, NO_CRITERIA);

    expect(page).toEqual(ok({ entries: newestFirst, end: 'end', matchCount: 50 }));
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

    expect(page).toEqual(ok({ entries: newestFirst.slice(0, 75), end: 'more', matchCount: 120 }));
  });

  it('rereads to the end when the cursor entry is the oldest match', async () => {
    const { entries } = inMemoryEntries();
    const newestFirst = await saveMany(entries, 60);

    const page = await createGetEntrySearch({ entries, accounts })({ userId: ADA }, NO_CRITERIA, {
      through: cursorOf(newestFirst[59]),
    });

    expect(page).toEqual(ok({ entries: newestFirst, end: 'end', matchCount: 60 }));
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
          matchCount: 6,
        }),
      );
      expect(afterSecond).toEqual(
        ok({ entries: [sameInstant[1], sameInstant[0], earlier], end: 'end' }),
      );
      expect(throughSecond).toEqual(ok({ entries: [later, sameInstant[3], sameInstant[2]], end: 'more', matchCount: 6 }));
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

  describe('the Match count', () => {
    const uncountable: EntryRepository = {
      ...inMemoryEntries().entries,
      countMatches: () => Promise.reject(new Error('The count was asked for.')),
    };

    it('counts every match beyond the first Search page', async () => {
      const { entries } = inMemoryEntries();
      await saveMany(entries, 120);

      const page = await createGetEntrySearch({ entries, accounts })({ userId: ADA }, NO_CRITERIA);

      expect(page.ok && page.value.matchCount).toBe(120);
    });

    it('counts every match beyond the Search result limit', async () => {
      const { entries } = inMemoryEntries();
      await saveMany(entries, 1020);

      const page = await createGetEntrySearch({ entries, accounts })({ userId: ADA }, NO_CRITERIA);

      expect(page.ok && page.value.matchCount).toBe(1020);
    });

    it('counts only the entries the Search criteria match, and only the signed-in User\'s', async () => {
      const { entries } = inMemoryEntries();
      for (const saved of [entry(1, '2026-09-01', 'rent'), entry(2, '2026-09-02', 'food')]) {
        await entries.save(ADA, saved);
      }
      await entries.save(GRACE, entry(3, '2026-09-03', 'rent'));
      const search = createGetEntrySearch({ entries, accounts });

      const rent = await search({ userId: ADA }, { memo: 'rent' });
      const nothing = await search({ userId: ADA }, { memo: 'tea' });

      expect(rent.ok && rent.value.matchCount).toBe(1);
      expect(nothing.ok && nothing.value.matchCount).toBe(0);
    });

    it('counts under the Search criteria when more than a Search page matches', async () => {
      const { entries } = inMemoryEntries();
      for (let n = 1; n <= 65; n += 1) {
        await entries.save(ADA, entry(n, '2026-09-01', n <= 60 ? 'rent' : 'food'));
      }

      const page = await createGetEntrySearch({ entries, accounts })({ userId: ADA }, { memo: 'rent' });

      expect(page.ok && page.value.matchCount).toBe(60);
    });

    it('answers a count on a reread, counting past the entries it reread', async () => {
      const { entries } = inMemoryEntries();
      const newestFirst = await saveMany(entries, 120);

      const page = await createGetEntrySearch({ entries, accounts })({ userId: ADA }, NO_CRITERIA, {
        through: cursorOf(newestFirst[74]),
      });

      expect(page.ok && page.value.matchCount).toBe(120);
    });

    it('runs no count query when the read already holds every match', async () => {
      const { entries } = inMemoryEntries();
      await saveMany(entries, 30);

      const page = await createGetEntrySearch({ entries: { ...entries, countMatches: uncountable.countMatches }, accounts })(
        { userId: ADA },
        NO_CRITERIA,
      );

      expect(page.ok && page.value.matchCount).toBe(30);
    });

    it('runs no count query on a reread that already holds every match', async () => {
      const { entries } = inMemoryEntries();
      const newestFirst = await saveMany(entries, 30);

      const page = await createGetEntrySearch({ entries: { ...entries, countMatches: uncountable.countMatches }, accounts })(
        { userId: ADA },
        NO_CRITERIA,
        { through: cursorOf(newestFirst[29]) },
      );

      expect(page.ok && page.value.matchCount).toBe(30);
    });

    it('answers none when continuing to a further Search page, and asks for no count', async () => {
      const { entries } = inMemoryEntries();
      const newestFirst = await saveMany(entries, 120);

      const page = await createGetEntrySearch({ entries: { ...entries, countMatches: uncountable.countMatches }, accounts })(
        { userId: ADA },
        NO_CRITERIA,
        { after: cursorOf(newestFirst[49]), shown: 50 },
      );

      expect(page.ok && page.value).toEqual({ entries: newestFirst.slice(50, 100), end: 'more' });
    });

    it('fails the read when the count fails', async () => {
      const { entries } = inMemoryEntries();
      await saveMany(entries, 60);
      const failure = domainError('DEPENDENCY_UNAVAILABLE', 'The count failed.');

      const page = await createGetEntrySearch({
        entries: { ...entries, countMatches: () => Promise.resolve(err(failure)) },
        accounts,
      })({ userId: ADA }, NO_CRITERIA);

      expect(page).toEqual(err(failure));
    });
  });
});
