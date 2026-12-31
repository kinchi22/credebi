import { describe, expect, it } from 'vitest';
import {
  domainError,
  err,
  isErr,
  type DomainError,
  isOk,
  ok,
  type AccountId,
  type EntryId,
  type Money,
  type UserId,
} from '@repo/contracts';
import { inMemoryAccounts } from '../../accounts/application/in-memory-accounts';
import { type Account } from '../../accounts/domain/account';
import { SIGNED_OUT, type AuthContext } from '../../auth/domain/auth-context';
import { type Entry, type EntryDraft } from '../domain/entry';
import { NO_CRITERIA } from '../domain/search-criteria';
import { type EntryRepository } from '../ports/entry-repository';
import { createDeleteEntry } from './delete-entry';
import { createEditEntries } from './edit-entries';
import { isEntriesRefusal } from './entries-refusal';
import { inMemoryEntries } from './in-memory-entries';
import { createPostEntry } from './post-entry';
import { createSearchEntries } from './search-entries';

const POSTED = new Date('2026-10-04T09:00:00.000Z');
const EDITED = new Date('2026-10-05T09:00:00.000Z');

const ADA_ID = '01920000-0000-7000-8000-0000000000a1' as UserId;
const GRACE_ID = '01920000-0000-7000-8000-0000000000a2' as UserId;
const ADA: AuthContext = { userId: ADA_ID };
const GRACE: AuthContext = { userId: GRACE_ID };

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

const DRAFT: EntryDraft = {
  entryDate: '2026-09-15',
  title: 'Stationers',
  memo: 'Office supplies',
  lines: [
    { account: EXPENSES, side: 'debit', amount: 12500 as Money },
    { account: CASH, side: 'credit', amount: 12500 as Money },
  ],
};

const CAFE = '01920000-0000-7000-8000-00000000c006' as AccountId;

const UNKNOWN_ID = '01920000-0000-7000-8000-0000000000ff' as EntryId;

function books(wrap: (entries: EntryRepository) => EntryRepository = (entries) => entries) {
  const held = inMemoryEntries();
  const unitOfWork: typeof held.unitOfWork = {
    run: (work) => held.unitOfWork.run((transactional, keys) => work(wrap(transactional), keys)),
  };
  let sequence = 0;
  const newEntryId = (): EntryId => {
    sequence += 1;
    return `01920000-0000-7000-8000-${sequence.toString().padStart(12, '0')}` as EntryId;
  };
  let clock = POSTED;
  const now = (): Date => clock;
  const { accounts, hold } = inMemoryAccounts();
  hold(ADA_ID, CHART);
  hold(GRACE_ID, CHART);
  const postEntry = createPostEntry({ entries: held.entries, accounts, unitOfWork: held.unitOfWork, newEntryId, now });
  const searchEntries = createSearchEntries({ entries: held.entries, accounts });
  let chartFailure: DomainError | undefined;
  const editEntries = createEditEntries({
    accounts: {
      ...accounts,
      readChart: (userId) => (chartFailure === undefined ? accounts.readChart(userId) : Promise.resolve(err(chartFailure))),
    },
    unitOfWork,
    newEntryId,
    now,
  });
  return {
    hold,
    unreadableChart: (failure: DomainError) => {
      chartFailure = failure;
    },
    post: async (auth: AuthContext, draft: Partial<EntryDraft> = {}): Promise<Entry> => {
      const posted = await postEntry(auth, { ...DRAFT, ...draft });
      expect(isOk(posted), 'test setup posted an entry that breaks a rule').toBe(true);
      return isOk(posted) ? posted.value.entry : ({} as Entry);
    },
    edit: (...args: Parameters<typeof editEntries>) => {
      clock = EDITED;
      return editEntries(...args);
    },
    deleteEntry: createDeleteEntry({ entries: held.entries, newEntryId, now }),
    shown: async (auth: AuthContext): Promise<readonly Entry[]> => {
      const found = await searchEntries(auth, NO_CRITERIA);
      return isOk(found) ? found.value : [];
    },
    rows: () => held.rows.length,
  };
}

function racedBooks(failure: DomainError) {
  let meanwhile = (): Promise<unknown> => Promise.resolve();
  const held = books((entries) => ({
    ...entries,
    saveCorrections: async () => {
      await meanwhile();
      return err(failure);
    },
  }));
  return {
    ...held,
    deleteWhileWriting: (id: EntryId) => {
      meanwhile = () => held.deleteEntry(ADA, id);
    },
  };
}

const byMemo = (entries: readonly Entry[]) => entries.toSorted((a, b) => a.memo.localeCompare(b.memo));

function refusalOf(result: Awaited<ReturnType<ReturnType<typeof createEditEntries>>>) {
  if (!isErr(result) || !isEntriesRefusal(result.error)) {
    return [];
  }
  return result.error.refused.map(({ id, error }) => ({ id, code: error.code }));
}

function inactiveOf(result: Parameters<typeof refusalOf>[0]) {
  if (!isErr(result) || !isEntriesRefusal(result.error)) {
    return [];
  }
  return result.error.refused.map(({ inactive }) => inactive);
}

function bothSidesOf(result: Parameters<typeof refusalOf>[0]) {
  if (!isErr(result) || !isEntriesRefusal(result.error)) {
    return [];
  }
  return result.error.refused.map(({ meetsOnBothSides }) => meetsOnBothSides);
}

describe('createEditEntries', () => {
  it('replaces every named Entry with the change, keeping its Entered at, and leaves the others', async () => {
    const { post, edit, shown } = books();
    const first = await post(ADA, { memo: 'First' });
    const second = await post(ADA, { memo: 'Second' });
    const kept = await post(ADA, { memo: 'Third' });

    expect(await edit(ADA, [first.id, second.id], { title: 'Grocer' })).toEqual(ok(2));

    const after = byMemo(await shown(ADA));
    expect(after.map((entry) => [entry.memo, entry.title])).toEqual([
      ['First', 'Grocer'],
      ['Second', 'Grocer'],
      ['Third', 'Stationers'],
    ]);
    expect(after.map((entry) => entry.enteredAt)).toEqual([POSTED, POSTED, POSTED]);
    expect(after.map((entry) => entry.createdAt)).toEqual([EDITED, EDITED, POSTED]);
    expect(after[2]?.id).toBe(kept.id);
    expect(after[0]?.lines).toEqual(first.lines);
  });

  it('corrects and counts only the Entries the change alters', async () => {
    const { post, edit, shown, rows } = books();
    const same = await post(ADA, { title: 'Grocer', memo: 'Same' });
    const other = await post(ADA, { memo: 'Other' });
    const before = rows();

    expect(await edit(ADA, [same.id, other.id], { title: 'Grocer' })).toEqual(ok(1));

    expect(rows()).toBe(before + 2);
    expect(byMemo(await shown(ADA)).find((entry) => entry.memo === 'Same')?.id).toBe(same.id);
  });

  it('writes nothing and answers none when no Entry would change', async () => {
    const { post, edit, rows } = books();
    const entry = await post(ADA);
    const before = rows();

    expect(await edit(ADA, [entry.id], { memo: entry.memo })).toEqual(ok(0));
    expect(rows()).toBe(before);
  });

  it('clears the memo', async () => {
    const { post, edit, shown } = books();
    const entry = await post(ADA);

    await edit(ADA, [entry.id], { memo: '' });

    expect((await shown(ADA)).map((after) => after.memo)).toEqual(['']);
  });

  it('keeps the order of Entries entered at the same moment, in whatever order they are named', async () => {
    const { post, edit, shown } = books();
    const first = await post(ADA, { memo: 'First' });
    const second = await post(ADA, { memo: 'Second' });
    const third = await post(ADA, { memo: 'Third' });

    await edit(ADA, [third.id, first.id, second.id], { title: 'Grocer' });

    expect((await shown(ADA)).map((entry) => entry.memo)).toEqual(['Third', 'Second', 'First']);
  });

  it('counts a repeated id once', async () => {
    const { post, edit, shown } = books();
    const entry = await post(ADA);

    expect(await edit(ADA, [entry.id, entry.id], { memo: 'Paper' })).toEqual(ok(1));
    expect(await shown(ADA)).toHaveLength(1);
  });

  it('writes nothing when any one Entry is refused, and names every refused one', async () => {
    const { post, edit, deleteEntry, shown, rows } = books();
    const kept = await post(ADA, { memo: 'Kept' });
    const reversed = await post(ADA, { memo: 'Reversed' });
    await deleteEntry(ADA, reversed.id);
    const graces = await post(GRACE);
    const before = rows();

    const edited = await edit(ADA, [kept.id, reversed.id, graces.id, UNKNOWN_ID], { memo: 'Paper' });

    expect(refusalOf(edited)).toEqual([
      { id: reversed.id, code: 'CONFLICT' },
      { id: graces.id, code: 'NOT_FOUND' },
      { id: UNKNOWN_ID, code: 'NOT_FOUND' },
    ]);
    expect(isErr(edited) && edited.error).toMatchObject({ code: 'CONFLICT', message: '3 of the entries cannot be edited.' });
    expect(isErr(edited) && isEntriesRefusal(edited.error) && edited.error.refused.at(-1)?.error.message).toContain(UNKNOWN_ID);
    expect(rows()).toBe(before);
    expect((await shown(ADA)).map((entry) => entry.memo)).toEqual(['Kept']);
  });

  it('refuses an Entry naming an Account no longer active on its day, and posts nothing', async () => {
    const { post, edit, hold, rows } = books();
    const entry = await post(ADA);
    hold(ADA_ID, [CHART[0] as Account, { ...(CHART[1] as Account), activeUntil: '2026-09-01' }]);
    const before = rows();

    const edited = await edit(ADA, [entry.id], { memo: 'Paper' });

    expect(refusalOf(edited)).toEqual([{ id: entry.id, code: 'INVALID_INPUT' }]);
    expect(inactiveOf(edited)).toEqual([['Expenses']]);
    expect(rows()).toBe(before);
  });

  it('names every Account of an Entry that is not active on its day', async () => {
    const { post, edit, hold } = books();
    const entry = await post(ADA);
    hold(ADA_ID, CHART.map((held) => ({ ...held, activeUntil: '2026-09-01' })));

    expect(inactiveOf(await edit(ADA, [entry.id], { memo: 'Paper' }))).toEqual([['Cash', 'Expenses']]);
  });

  it('blames no Account for an Entry refused for another reason, though it names one not active on its day', async () => {
    const { post, edit, hold } = books();
    const entry = await post(ADA);
    hold(ADA_ID, [{ ...(CHART[0] as Account), activeUntil: '2026-09-01' }]);

    const edited = await edit(ADA, [entry.id], { memo: 'Paper' });

    expect(refusalOf(edited)).toEqual([{ id: entry.id, code: 'INVALID_INPUT' }]);
    expect(inactiveOf(edited)).toEqual([undefined]);
  });

  it('replaces an Account across the Entries that name it, keeping Sides and amounts', async () => {
    const { post, edit, shown, hold } = books();
    const entry = await post(ADA);
    hold(ADA_ID, [...CHART, account(CAFE, 'expense', 'Cafe')]);

    expect(await edit(ADA, [entry.id], { accountReplacement: { from: EXPENSES, to: CAFE } })).toEqual(ok(1));

    const [after] = await shown(ADA);
    expect(after?.lines.map(({ accountName, side, amount }) => [accountName, side, amount])).toEqual([
      ['Cafe', 'debit', 12500],
      ['Cash', 'credit', 12500],
    ]);
  });

  it('refuses a replacement that would put one Account on both Sides, writing nothing', async () => {
    const { post, edit, rows } = books();
    const entry = await post(ADA);
    const before = rows();

    const edited = await edit(ADA, [entry.id], { accountReplacement: { from: EXPENSES, to: CASH } });

    expect(refusalOf(edited)).toEqual([{ id: entry.id, code: 'INVALID_INPUT' }]);
    expect(bothSidesOf(edited)).toEqual([true]);
    expect(rows()).toBe(before);
  });

  it('refuses a new Account not active on the new day the same edit moves the Entry to', async () => {
    const { post, edit, rows, hold } = books();
    const entry = await post(ADA);
    hold(ADA_ID, [...CHART, { ...account(CAFE, 'expense', 'Cafe'), activeFrom: '2026-09-01' }]);
    const before = rows();

    const edited = await edit(ADA, [entry.id], {
      entryDate: '2026-08-20',
      accountReplacement: { from: EXPENSES, to: CAFE },
    });

    expect(inactiveOf(edited)).toEqual([['Cafe']]);
    expect(rows()).toBe(before);
  });

  it('refuses a replacement by an Account that is not in the User\'s Chart, another User\'s included', async () => {
    const { post, edit, rows, hold } = books();
    const entry = await post(ADA);
    hold(GRACE_ID, [...CHART, account(CAFE, 'expense', 'Cafe')]);
    const before = rows();

    const edited = await edit(ADA, [entry.id], { accountReplacement: { from: EXPENSES, to: CAFE } });

    expect(refusalOf(edited)).toEqual([{ id: entry.id, code: 'INVALID_INPUT' }]);
    expect(rows()).toBe(before);
  });

  it('moves every Entry to the new calendar day, keeping its Entered at', async () => {
    const { post, edit, shown } = books();
    const entry = await post(ADA);

    expect(await edit(ADA, [entry.id], { entryDate: '2026-08-20' })).toEqual(ok(1));

    expect((await shown(ADA)).map((after) => [after.entryDate, after.enteredAt])).toEqual([['2026-08-20', POSTED]]);
  });

  it('names the Account not active on the new day for each Entry that names it, and the gone ones beside them', async () => {
    const { post, edit, hold, rows } = books();
    const fine = await post(ADA, { memo: 'Fine', lines: [
      { account: EXPENSES, side: 'debit', amount: 100 as Money },
      { account: EXPENSES, side: 'credit', amount: 100 as Money },
    ] });
    const paid = await post(ADA, { memo: 'Paid' });
    hold(ADA_ID, [{ ...(CHART[0] as Account), activeFrom: '2026-09-01' }, CHART[1] as Account]);
    const before = rows();

    const edited = await edit(ADA, [fine.id, paid.id, UNKNOWN_ID], { entryDate: '2026-08-20' });

    expect(refusalOf(edited)).toEqual([
      { id: paid.id, code: 'INVALID_INPUT' },
      { id: UNKNOWN_ID, code: 'NOT_FOUND' },
    ]);
    expect(inactiveOf(edited)).toEqual([['Cash'], undefined]);
    expect(rows()).toBe(before);
  });

  it.each([
    ['a Title', { title: 'x'.repeat(41) }, 'TITLE_TOO_LONG'],
    ['a memo', { memo: 'x'.repeat(201) }, 'MEMO_TOO_LONG'],
  ])('refuses %s over its limit, even with no Entry it would change', async (_case, change, code) => {
    const { edit } = books();

    const edited = await edit(ADA, [UNKNOWN_ID], change);

    expect(isErr(edited) && edited.error.code).toBe(code);
  });

  it('answers dependency unavailable when the chart cannot be read, and changes nothing', async () => {
    const down = domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.');
    const { post, edit, rows, unreadableChart } = books();
    const entry = await post(ADA);
    const before = rows();
    unreadableChart(down);

    expect(await edit(ADA, [entry.id], { memo: 'Paper' })).toEqual(err(down));
    expect(rows()).toBe(before);
  });

  it('answers unauthenticated for nobody, and changes nothing', async () => {
    const { post, edit, rows } = books();
    const entry = await post(ADA);
    const before = rows();

    const edited = await edit(SIGNED_OUT, [entry.id], { memo: 'Paper' });

    expect(isErr(edited) && edited.error.code).toBe('UNAUTHENTICATED');
    expect(rows()).toBe(before);
  });

  it('answers dependency unavailable, not a refusal, when an Entry cannot be read', async () => {
    const down = domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.');
    const { edit } = books((entries) => ({ ...entries, findMany: () => Promise.resolve(err(down)) }));

    expect(await edit(ADA, [UNKNOWN_ID], { memo: 'Paper' })).toEqual(err(down));
  });

  it('writes nothing when the Corrections cannot all be saved', async () => {
    const down = domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.');
    const { post, edit, shown } = books((entries) => ({
      ...entries,
      saveCorrections: async (userId, corrections) => {
        await entries.saveCorrections(userId, corrections.slice(0, 1));
        return err(down);
      },
    }));
    const first = await post(ADA, { memo: 'First' });
    const second = await post(ADA, { memo: 'Second' });

    expect(await edit(ADA, [first.id, second.id], { title: 'Grocer' })).toEqual(err(down));
    expect((await shown(ADA)).map((entry) => entry.title)).toEqual(['Stationers', 'Stationers']);
  });

  it('names the Entry reversed while the Corrections were being written, and posts nothing', async () => {
    const { post, edit, shown, rows, deleteWhileWriting } = racedBooks(
      domainError('CONFLICT', 'One of the entries is reversed already.'),
    );
    const first = await post(ADA, { memo: 'First' });
    const second = await post(ADA, { memo: 'Second' });
    deleteWhileWriting(second.id);
    const before = rows();

    const edited = await edit(ADA, [first.id, second.id], { title: 'Grocer' });

    expect(refusalOf(edited)).toEqual([{ id: second.id, code: 'CONFLICT' }]);
    expect(rows()).toBe(before + 1);
    expect((await shown(ADA)).map((entry) => [entry.memo, entry.title])).toEqual([['First', 'Stationers']]);
  });

  it('answers the conflict itself when no Entry can be named for it', async () => {
    const conflict = domainError('CONFLICT', 'One of the entries is reversed already.');
    const { post, edit, rows } = books((entries) => ({
      ...entries,
      saveCorrections: () => Promise.resolve(err(conflict)),
    }));
    const entry = await post(ADA);
    const before = rows();

    expect(await edit(ADA, [entry.id], { memo: 'Paper' })).toEqual(err(conflict));
    expect(rows()).toBe(before);
  });

  it('answers that the Entries cannot be read when they cannot be read again after a conflict', async () => {
    const down = domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.');
    let reads = 0;
    const { post, edit } = books((entries) => ({
      ...entries,
      findMany: (userId, ids) => {
        reads += 1;
        return reads === 1 ? entries.findMany(userId, ids) : Promise.resolve(err(down));
      },
      saveCorrections: () => Promise.resolve(err(domainError('CONFLICT', 'Reversed already.'))),
    }));
    const entry = await post(ADA);

    expect(await edit(ADA, [entry.id], { memo: 'Paper' })).toEqual(err(down));
  });

  it('answers any other failed write as it is, even when an Entry was reversed meanwhile', async () => {
    const down = domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.');
    const { post, edit, deleteWhileWriting } = racedBooks(down);
    const entry = await post(ADA);
    deleteWhileWriting(entry.id);

    expect(await edit(ADA, [entry.id], { memo: 'Paper' })).toEqual(err(down));
  });
});
