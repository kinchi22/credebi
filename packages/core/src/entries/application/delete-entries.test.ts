import { describe, expect, it } from 'vitest';
import {
  domainError,
  err,
  isErr,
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
import { type Reversal } from '../domain/reversal';
import { NO_CRITERIA } from '../domain/search-criteria';
import { type EntryRepository } from '../ports/entry-repository';
import { createDeleteEntries } from './delete-entries';
import { createDeleteEntry } from './delete-entry';
import { isEntriesRefusal } from './entries-refusal';
import { inMemoryEntries } from './in-memory-entries';
import { createPostEntry } from './post-entry';
import { createSearchEntries } from './search-entries';

const NOW = new Date('2026-10-04T09:00:00.000Z');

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

const UNKNOWN_ID = '01920000-0000-7000-8000-0000000000ff' as EntryId;

function books(wrap: (entries: EntryRepository) => EntryRepository = (entries) => entries): {
  readonly post: (auth: AuthContext, memo: string) => Promise<Entry>;
  readonly deleteEntries: ReturnType<typeof createDeleteEntries>;
  readonly deleteEntry: ReturnType<typeof createDeleteEntry>;
  readonly memos: (auth: AuthContext) => Promise<readonly string[]>;
  readonly reversals: Reversal[];
} {
  const held = inMemoryEntries();
  const reversals: Reversal[] = [];
  const entries = wrap(held.entries);
  const unitOfWork: typeof held.unitOfWork = {
    run: (work) =>
      held.unitOfWork.run((transactional, keys) =>
        work(
          wrap({
            ...transactional,
            saveReversal: (userId, reversal) => {
              reversals.push(reversal);
              return transactional.saveReversal(userId, reversal);
            },
          }),
          keys,
        ),
      ),
  };
  let sequence = 0;
  const newEntryId = (): EntryId => {
    sequence += 1;
    return `01920000-0000-7000-8000-${sequence.toString().padStart(12, '0')}` as EntryId;
  };
  const now = (): Date => NOW;
  const { accounts, hold } = inMemoryAccounts();
  hold(ADA_ID, CHART);
  hold(GRACE_ID, CHART);
  const postEntry = createPostEntry({ entries, accounts, unitOfWork, newEntryId, now });
  const searchEntries = createSearchEntries({ entries, accounts });
  return {
    post: async (auth, memo) => {
      const posted = await postEntry(auth, { ...DRAFT, memo });
      expect(isOk(posted), 'test setup posted an entry that breaks a rule').toBe(true);
      return isOk(posted) ? posted.value.entry : ({} as Entry);
    },
    deleteEntries: createDeleteEntries({ unitOfWork, newEntryId, now }),
    deleteEntry: createDeleteEntry({ entries, newEntryId, now }),
    memos: async (auth) => {
      const found = await searchEntries(auth, NO_CRITERIA);
      return isOk(found) ? found.value.map((entry) => entry.memo) : [];
    },
    reversals,
  };
}

function refusalOf(
  result: Awaited<ReturnType<ReturnType<typeof createDeleteEntries>>>,
): readonly { readonly id: EntryId; readonly code: string }[] {
  if (!isErr(result) || !isEntriesRefusal(result.error)) {
    return [];
  }
  return result.error.refused.map(({ id, error }) => ({ id, code: error.code }));
}

describe('createDeleteEntries', () => {
  it('reverses every named Entry and leaves the others', async () => {
    const { post, deleteEntries, memos } = books();
    const first = await post(ADA, 'First');
    const second = await post(ADA, 'Second');
    await post(ADA, 'Kept');

    expect(await deleteEntries(ADA, [first.id, second.id])).toEqual(ok(undefined));
    expect(await memos(ADA)).toEqual(['Kept']);
  });

  it('posts each Reversal as a single delete does: its lines with each Side swapped, on its day, under its memo', async () => {
    const { post, deleteEntries, reversals } = books();
    const doomed = await post(ADA, 'Posted by mistake');

    await deleteEntries(ADA, [doomed.id]);

    expect(reversals).toEqual([
      {
        id: expect.not.stringMatching(doomed.id) as unknown,
        reverses: doomed.id,
        entryDate: doomed.entryDate,
        title: 'Stationers',
        memo: 'Posted by mistake',
        total: doomed.total,
        createdAt: NOW,
        enteredAt: NOW,
        lines: [
          { account: EXPENSES, accountName: 'Expenses', side: 'credit', amount: 12500 },
          { account: CASH, accountName: 'Cash', side: 'debit', amount: 12500 },
        ],
      },
    ]);
  });

  it('counts a repeated id once', async () => {
    const { post, deleteEntries, memos, reversals } = books();
    const doomed = await post(ADA, 'Posted by mistake');

    expect(await deleteEntries(ADA, [doomed.id, doomed.id, doomed.id])).toEqual(ok(undefined));
    expect(reversals).toHaveLength(1);
    expect(await memos(ADA)).toEqual([]);
  });

  it('posts nothing for an empty list', async () => {
    const { post, deleteEntries, memos, reversals } = books();
    await post(ADA, 'Kept');

    expect(await deleteEntries(ADA, [])).toEqual(ok(undefined));
    expect(reversals).toEqual([]);
    expect(await memos(ADA)).toEqual(['Kept']);
  });

  it('writes nothing when any one Entry is refused, and names it', async () => {
    const { post, deleteEntries, memos, reversals } = books();
    const first = await post(ADA, 'First');
    const second = await post(ADA, 'Second');

    const deleted = await deleteEntries(ADA, [first.id, UNKNOWN_ID, second.id]);

    expect(refusalOf(deleted)).toEqual([{ id: UNKNOWN_ID, code: 'NOT_FOUND' }]);
    expect(reversals).toEqual([]);
    expect(await memos(ADA)).toEqual(['Second', 'First']);
  });

  it('answers a conflict whose message counts the refused Entries', async () => {
    const { deleteEntries } = books();

    const deleted = await deleteEntries(ADA, [UNKNOWN_ID]);

    expect(isErr(deleted) && deleted.error).toMatchObject({
      code: 'CONFLICT',
      message: '1 of the entries cannot be deleted.',
    });
  });

  it('names every refused Entry with its own error, in the order given', async () => {
    const { post, deleteEntries, deleteEntry, memos } = books();
    const kept = await post(ADA, 'Kept');
    const reversedAlready = await post(ADA, 'Reversed already');
    await deleteEntry(ADA, reversedAlready.id);
    const graces = await post(GRACE, 'Grace');

    const deleted = await deleteEntries(ADA, [reversedAlready.id, kept.id, graces.id, UNKNOWN_ID]);

    expect(refusalOf(deleted)).toEqual([
      { id: reversedAlready.id, code: 'CONFLICT' },
      { id: graces.id, code: 'NOT_FOUND' },
      { id: UNKNOWN_ID, code: 'NOT_FOUND' },
    ]);
    expect(await memos(ADA)).toEqual(['Kept']);
    expect(await memos(GRACE)).toEqual(['Grace']);
  });

  it('refuses a Reversal, which is never reversed', async () => {
    const { post, deleteEntries, reversals } = books();
    const doomed = await post(ADA, 'Posted by mistake');
    await deleteEntries(ADA, [doomed.id]);
    const [reversal] = reversals;

    const again = await deleteEntries(ADA, [reversal?.id ?? UNKNOWN_ID]);

    expect(reversal).toBeDefined();
    expect(refusalOf(again)).toEqual([{ id: reversal?.id, code: 'NOT_FOUND' }]);
  });

  it("answers another User's Entry as missing, and leaves it in their books", async () => {
    const { post, deleteEntries, memos } = books();
    const graces = await post(GRACE, 'Grace');

    const deleted = await deleteEntries(ADA, [graces.id]);

    expect(refusalOf(deleted)).toEqual([{ id: graces.id, code: 'NOT_FOUND' }]);
    expect(await memos(GRACE)).toEqual(['Grace']);
  });

  it('answers unauthenticated for nobody, and deletes nothing', async () => {
    const { post, deleteEntries, memos } = books();
    const kept = await post(ADA, 'Kept');

    const deleted = await deleteEntries(SIGNED_OUT, [kept.id]);

    expect(isErr(deleted) && deleted.error.code).toBe('UNAUTHENTICATED');
    expect(await memos(ADA)).toEqual(['Kept']);
  });

  it('answers dependency unavailable, not a refusal, when an Entry cannot be read', async () => {
    const down = domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.');
    const { deleteEntries } = books((entries) => ({
      ...entries,
      find: () => Promise.resolve(err(down)),
    }));

    expect(await deleteEntries(ADA, [UNKNOWN_ID])).toEqual(err(down));
  });

  it('names an Entry whose Reversal loses a race, and writes nothing', async () => {
    let saved = 0;
    const racing = domainError('CONFLICT', 'Reversed already.');
    const { post, deleteEntries, memos } = books((entries) => ({
      ...entries,
      saveReversal: (userId, reversal) => {
        saved += 1;
        return saved === 2
          ? Promise.resolve(err(racing))
          : entries.saveReversal(userId, reversal);
      },
    }));
    const first = await post(ADA, 'First');
    const second = await post(ADA, 'Second');

    const deleted = await deleteEntries(ADA, [first.id, second.id]);

    expect(refusalOf(deleted)).toEqual([{ id: second.id, code: 'CONFLICT' }]);
    expect(isErr(deleted) && deleted.error.message).toBe('1 of the entries cannot be deleted.');
    expect(await memos(ADA)).toEqual(['Second', 'First']);
  });

  it('writes nothing when a later Reversal cannot be saved', async () => {
    const down = domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.');
    let saved = 0;
    const { post, deleteEntries, memos } = books((entries) => ({
      ...entries,
      saveReversal: (userId, reversal) => {
        saved += 1;
        return saved === 2
          ? Promise.resolve(err(down))
          : entries.saveReversal(userId, reversal);
      },
    }));
    const first = await post(ADA, 'First');
    const second = await post(ADA, 'Second');

    expect(await deleteEntries(ADA, [first.id, second.id])).toEqual(err(down));
    expect(await memos(ADA)).toEqual(['Second', 'First']);
  });
});
