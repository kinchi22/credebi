import { describe, expect, it } from 'vitest';
import { isOk, ok, type AccountId, type EntryId, type Money, type UserId } from '@repo/contracts';
import { makeEntry, type Entry } from '../domain/entry';
import { makeReversal } from '../domain/reversal';
import { type SearchWindow } from '../domain/entry-log';
import { type EntryRepository } from '../ports/entry-repository';
import { inMemoryEntries } from './in-memory-entries';

const ADA = '01920000-0000-7000-8000-0000000000a1' as UserId;
const GRACE = '01920000-0000-7000-8000-0000000000a2' as UserId;
const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;
const EXPENSES = '01920000-0000-7000-8000-00000000c005' as AccountId;
const NAMES = new Map([
  [CASH, { id: CASH, name: 'Cash' }],
  [EXPENSES, { id: EXPENSES, name: 'Expenses' }],
]);

function spent(n: number, amount: number): Entry {
  const made = makeEntry(
    {
      entryDate: '2026-06-15',
      title: '',
      memo: '',
      lines: [
        { account: EXPENSES, side: 'debit', amount: amount as Money },
        { account: CASH, side: 'credit', amount: amount as Money },
      ],
    },
    {
      id: `01920000-0000-7000-8000-${String(n).padStart(12, '0')}` as EntryId,
      createdAt: new Date('2026-10-01T00:00:00.000Z'),
      enteredAt: new Date('2026-10-01T00:00:00.000Z'),
    },
    NAMES,
  );
  expect(isOk(made), 'test setup built an entry that breaks a rule').toBe(true);
  return isOk(made) ? made.value : ({} as Entry);
}

describe('inMemoryEntries accountTotals', () => {
  it('refuses sums too large for an amount to hold, rather than answering with them', async () => {
    const { entries } = inMemoryEntries();
    await entries.save(ADA, spent(1, Number.MAX_SAFE_INTEGER));
    await entries.save(ADA, spent(2, Number.MAX_SAFE_INTEGER));

    const totals = await entries.accountTotals(ADA, { from: '2026-06-01', to: '2026-06-30' });

    expect(!totals.ok && totals.error.code).toBe('INVALID_AMOUNT');
  });
});

describe('inMemoryEntries dailyAccountTotals', () => {
  it('refuses sums too large for an amount to hold, rather than answering with them', async () => {
    const { entries } = inMemoryEntries();
    await entries.save(ADA, spent(1, Number.MAX_SAFE_INTEGER));
    await entries.save(ADA, spent(2, Number.MAX_SAFE_INTEGER));

    const totals = await entries.dailyAccountTotals(ADA, { account: EXPENSES }, false);

    expect(!totals.ok && totals.error.code).toBe('INVALID_AMOUNT');
  });
});

describe('inMemoryEntries dailyAccountTotals opening', () => {
  const FROM_LATER = { account: EXPENSES, from: '2026-07-01', to: '2026-07-31' };

  const within = { ...spent(3, 7), entryDate: '2026-07-10' };

  it.each([
    ['sums what came before the range when asked for', true, 300],
    ['sums nothing before the range otherwise', false, 0],
  ])('%s', async (_case, withOpening, debit) => {
    const { entries } = inMemoryEntries();
    await entries.save(ADA, spent(1, 100));
    await entries.save(ADA, spent(2, 200));
    await entries.save(ADA, within);

    const totals = await entries.dailyAccountTotals(ADA, FROM_LATER, withOpening);

    expect(totals).toEqual(ok({ opening: { debit, credit: 0 }, days: [{ day: '2026-07-10', debit: 7, credit: 0 }] }));
  });

  it('refuses an opening sum too large for an amount to hold', async () => {
    const { entries } = inMemoryEntries();
    await entries.save(ADA, spent(1, Number.MAX_SAFE_INTEGER));
    await entries.save(ADA, spent(2, Number.MAX_SAFE_INTEGER));
    await entries.save(ADA, within);

    const totals = await entries.dailyAccountTotals(ADA, FROM_LATER, true);

    expect(!totals.ok && totals.error.code).toBe('INVALID_AMOUNT');
  });

  it.each([
    ['small', 100],
    ['too large for an amount to hold', Number.MAX_SAFE_INTEGER],
  ])('sums nothing when no Entry matches in the range, though what came before it is %s', async (_case, amount) => {
    const { entries } = inMemoryEntries();
    await entries.save(ADA, spent(1, amount));
    await entries.save(ADA, spent(2, amount));

    const totals = await entries.dailyAccountTotals(ADA, FROM_LATER, true);

    expect(totals).toEqual(ok({ opening: { debit: 0, credit: 0 }, days: [] }));
  });
});

function stamped(n: number, enteredAt: string, entryDate = '2026-06-15', createdAt = enteredAt): Entry {
  return {
    ...spent(n, 100),
    entryDate,
    createdAt: new Date(createdAt),
    enteredAt: new Date(enteredAt),
  };
}

async function logged(entries: EntryRepository, userId: UserId): Promise<number[]> {
  const log = await entries.entryLog(userId, { count: 100 });
  return isOk(log) ? log.value.entries.map((entry) => Number(entry.id.slice(-12))) : [];
}

describe('inMemoryEntries entryLog', () => {
  it('lists entries by when they were entered, newest first, whatever their dates', async () => {
    const { entries } = inMemoryEntries();
    await entries.save(ADA, stamped(1, '2026-10-01T10:00:00.000Z', '2026-12-31', '2026-10-01T12:00:00.000Z'));
    await entries.save(ADA, stamped(2, '2026-10-01T12:00:00.000Z', '2026-01-01', '2026-10-01T10:00:00.000Z'));
    await entries.save(ADA, stamped(3, '2026-10-01T11:00:00.000Z', '2026-06-15', '2026-09-01T00:00:00.000Z'));

    expect(await logged(entries, ADA)).toEqual([2, 3, 1]);
  });

  it('puts the larger entry id first when two were entered at the same moment', async () => {
    const { entries } = inMemoryEntries();
    await entries.save(ADA, stamped(2, '2026-10-01T10:00:00.000Z'));
    await entries.save(ADA, stamped(3, '2026-10-01T10:00:00.000Z'));
    await entries.save(ADA, stamped(1, '2026-10-01T10:00:00.000Z'));

    expect(await logged(entries, ADA)).toEqual([3, 2, 1]);
  });

  it('lists only the entries of the User asked about', async () => {
    const { entries } = inMemoryEntries();
    await entries.save(ADA, stamped(1, '2026-10-01T10:00:00.000Z'));
    await entries.save(GRACE, stamped(2, '2026-10-01T11:00:00.000Z'));

    expect(await logged(entries, ADA)).toEqual([1]);
    expect(await logged(entries, GRACE)).toEqual([2]);
  });

  it('leaves out reversals and the entries they reversed', async () => {
    const { entries } = inMemoryEntries();
    const wrong = stamped(2, '2026-10-01T11:00:00.000Z');
    await entries.save(ADA, stamped(1, '2026-10-01T10:00:00.000Z'));
    await entries.save(ADA, wrong);
    await entries.saveReversal(
      ADA,
      makeReversal(wrong, {
        id: '01920000-0000-7000-8000-000000000009' as EntryId,
        createdAt: new Date('2026-10-01T12:00:00.000Z'),
        enteredAt: new Date('2026-10-01T12:00:00.000Z'),
      }),
    );

    expect(await logged(entries, ADA)).toEqual([1]);
  });

  it('answers with an empty list when the User has no entries', async () => {
    const { entries } = inMemoryEntries();
    await entries.save(GRACE, stamped(1, '2026-10-01T10:00:00.000Z'));

    expect(await entries.entryLog(ADA, { count: 5 })).toEqual({
      ok: true,
      value: { entries: [], more: false },
    });
  });

  it('answers with the first entries up to the count and says that more remain', async () => {
    const { entries } = inMemoryEntries();
    for (const n of [1, 2, 3]) {
      await entries.save(ADA, stamped(n, `2026-10-01T1${String(n)}:00:00.000Z`));
    }

    const log = await entries.entryLog(ADA, { count: 2 });

    expect(isOk(log) && log.value.entries.map((entry) => Number(entry.id.slice(-12)))).toEqual([3, 2]);
    expect(isOk(log) && log.value.more).toBe(true);
  });

  it('says that no more remain when exactly the count are left', async () => {
    const { entries } = inMemoryEntries();
    await entries.save(ADA, stamped(1, '2026-10-01T10:00:00.000Z'));
    await entries.save(ADA, stamped(2, '2026-10-01T11:00:00.000Z'));

    const log = await entries.entryLog(ADA, { count: 2 });

    expect(isOk(log) && log.value.more).toBe(false);
  });

  it('starts strictly after the cursor, by entered at and then by id', async () => {
    const { entries } = inMemoryEntries();
    await entries.save(ADA, stamped(1, '2026-10-01T10:00:00.000Z'));
    await entries.save(ADA, stamped(2, '2026-10-01T10:00:00.000Z'));
    await entries.save(ADA, stamped(3, '2026-10-01T10:00:00.000Z'));
    await entries.save(ADA, stamped(4, '2026-10-01T11:00:00.000Z'));
    const cursor = {
      enteredAt: new Date('2026-10-01T10:00:00.000Z'),
      id: '01920000-0000-7000-8000-000000000002' as EntryId,
    };

    const log = await entries.entryLog(ADA, { after: cursor, count: 10 });

    expect(isOk(log) && log.value.entries.map((entry) => Number(entry.id.slice(-12)))).toEqual([1]);
  });

  it('starts after a cursor whose own entry has since been reversed', async () => {
    const { entries } = inMemoryEntries();
    const reversedLater = stamped(2, '2026-10-01T11:00:00.000Z');
    await entries.save(ADA, stamped(1, '2026-10-01T10:00:00.000Z'));
    await entries.save(ADA, reversedLater);
    await entries.saveReversal(
      ADA,
      makeReversal(reversedLater, {
        id: '01920000-0000-7000-8000-000000000009' as EntryId,
        createdAt: new Date('2026-10-01T12:00:00.000Z'),
        enteredAt: new Date('2026-10-01T12:00:00.000Z'),
      }),
    );

    const log = await entries.entryLog(ADA, {
      after: { enteredAt: reversedLater.enteredAt, id: reversedLater.id },
      count: 10,
    });

    expect(isOk(log) && log.value.entries.map((entry) => Number(entry.id.slice(-12)))).toEqual([1]);
  });

  it('keeps an older entry whose id is larger than the cursor id', async () => {
    const { entries } = inMemoryEntries();
    await entries.save(ADA, stamped(9, '2026-10-01T10:00:00.000Z'));
    await entries.save(ADA, stamped(2, '2026-10-01T11:00:00.000Z'));

    const log = await entries.entryLog(ADA, {
      after: {
        enteredAt: new Date('2026-10-01T11:00:00.000Z'),
        id: '01920000-0000-7000-8000-000000000002' as EntryId,
      },
      count: 10,
    });

    expect(isOk(log) && log.value.entries.map((entry) => Number(entry.id.slice(-12)))).toEqual([9]);
  });

  it('leaves out a newer entry whose id is smaller than the cursor id', async () => {
    const { entries } = inMemoryEntries();
    await entries.save(ADA, stamped(1, '2026-10-01T11:00:00.000Z'));
    await entries.save(ADA, stamped(5, '2026-10-01T10:00:00.000Z'));

    const log = await entries.entryLog(ADA, {
      after: {
        enteredAt: new Date('2026-10-01T10:00:00.000Z'),
        id: '01920000-0000-7000-8000-000000000005' as EntryId,
      },
      count: 10,
    });

    expect(isOk(log) && log.value.entries).toEqual([]);
  });
});

async function searched(
  entries: EntryRepository,
  userId: UserId,
  window?: SearchWindow,
): Promise<number[]> {
  const found = await entries.search(userId, {}, window);
  return isOk(found) ? found.value.entries.map((entry) => Number(entry.id.slice(-12))) : [];
}

describe('inMemoryEntries search', () => {
  it('lists the latest day first, then by Entered at whatever the created time, then by larger id', async () => {
    const { entries } = inMemoryEntries();
    await entries.save(ADA, stamped(1, '2026-10-01T10:00:00.000Z', '2026-06-15', '2026-10-05T00:00:00.000Z'));
    await entries.save(ADA, stamped(2, '2026-10-01T12:00:00.000Z', '2026-06-15', '2026-10-02T00:00:00.000Z'));
    await entries.save(ADA, stamped(3, '2026-10-01T12:00:00.000Z', '2026-06-15', '2026-10-02T00:00:00.000Z'));
    await entries.save(ADA, stamped(4, '2026-09-01T00:00:00.000Z', '2026-06-16'));
    await entries.save(GRACE, stamped(5, '2026-12-01T00:00:00.000Z', '2026-06-16'));

    expect(await searched(entries, ADA)).toEqual([4, 3, 2, 1]);
  });

  it('continues after a cursor by Entered at, repeating and skipping none', async () => {
    const { entries } = inMemoryEntries();
    await entries.save(ADA, stamped(1, '2026-10-01T10:00:00.000Z', '2026-06-15', '2026-10-05T00:00:00.000Z'));
    await entries.save(ADA, stamped(2, '2026-10-01T12:00:00.000Z', '2026-06-15', '2026-10-02T00:00:00.000Z'));
    await entries.save(ADA, stamped(3, '2026-10-01T11:00:00.000Z', '2026-06-15', '2026-10-03T00:00:00.000Z'));

    const after = { entryDate: '2026-06-15', enteredAt: new Date('2026-10-01T12:00:00.000Z'), id: spent(2, 100).id };

    expect(await searched(entries, ADA, { after, count: 10 })).toEqual([3, 1]);
  });

  it('continues through Entries tied on Entered at by larger id first, whatever their created times', async () => {
    const { entries } = inMemoryEntries();
    const at = '2026-10-01T12:00:00.000Z';
    await entries.save(ADA, stamped(1, at, '2026-06-15', '2026-10-03T00:00:00.000Z'));
    await entries.save(ADA, stamped(2, at, '2026-06-15', '2026-10-02T00:00:00.000Z'));
    await entries.save(ADA, stamped(3, at, '2026-06-15', '2026-10-01T00:00:00.000Z'));

    const after = { entryDate: '2026-06-15', enteredAt: new Date(at), id: spent(3, 100).id };
    const next = await searched(entries, ADA, { after, count: 1 });

    expect(next).toEqual([2]);
    expect(
      await searched(entries, ADA, { after: { ...after, id: spent(2, 100).id }, count: 10 }),
    ).toEqual([1]);
  });
});

describe('inMemoryEntries cursors', () => {
  const at = new Date('2026-10-01T12:00:00.000Z');

  async function held(): Promise<EntryRepository> {
    const { entries } = inMemoryEntries();
    await entries.save(ADA, stamped(9, '2026-10-01T11:00:00.000Z', '2026-06-15'));
    await entries.save(ADA, stamped(2, '2026-10-01T12:00:00.000Z', '2026-06-15'));
    await entries.save(ADA, stamped(3, '2026-10-01T12:00:00.000Z', '2026-06-15'));
    await entries.save(ADA, stamped(1, '2026-10-01T13:00:00.000Z', '2026-06-14'));
    await entries.save(ADA, stamped(4, '2026-10-01T10:00:00.000Z', '2026-06-16'));
    return entries;
  }

  it('continues a search into earlier days, whenever their entries were entered', async () => {
    const entries = await held();
    const after = { entryDate: '2026-06-15', enteredAt: at, id: spent(2, 100).id };

    expect(await searched(entries, ADA, { after, count: 10 })).toEqual([9, 1]);
  });

  it('reads a search down to the cursor, including it', async () => {
    const entries = await held();
    const through = { entryDate: '2026-06-15', enteredAt: at, id: spent(2, 100).id };

    expect(await searched(entries, ADA, { through, count: 10 })).toEqual([4, 3, 2]);
  });

  it('reads the log down to the cursor, including it', async () => {
    const entries = await held();
    const log = await entries.entryLog(ADA, {
      through: { enteredAt: at, id: spent(2, 100).id },
      count: 10,
    });

    expect(isOk(log) && log.value.entries.map((entry) => Number(entry.id.slice(-12)))).toEqual([1, 3, 2]);
  });
});

describe('inMemoryEntries saveCorrections', () => {
  const correctionOf = (original: Entry, reversal: number, replacement: number) => ({
    reversal: makeReversal(original, {
      id: spent(reversal, 100).id,
      createdAt: original.createdAt,
      enteredAt: original.createdAt,
    }),
    replacement: spent(replacement, 200),
  });

  it('refuses the Correction of an Entry reversed already as a conflict', async () => {
    const { entries } = inMemoryEntries();
    const original = spent(1, 100);
    await entries.save(ADA, original);
    await entries.saveCorrections(ADA, [correctionOf(original, 2, 3)]);

    const again = await entries.saveCorrections(ADA, [correctionOf(original, 4, 5)]);

    expect(!again.ok && again.error.code).toBe('CONFLICT');
    expect(await logged(entries, ADA)).toEqual([3]);
  });
});
