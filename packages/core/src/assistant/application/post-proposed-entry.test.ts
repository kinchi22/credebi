import { describe, expect, it } from 'vitest';
import {
  domainError,
  err,
  ok,
  type AccountId,
  type AssistantPostInput,
  type EntryId,
  type Money,
  type UserId,
} from '@repo/contracts';
import { inMemoryAccounts } from '../../accounts/application/in-memory-accounts';
import { type Account } from '../../accounts/domain/account';
import { SIGNED_OUT, type AuthContext } from '../../auth/domain/auth-context';
import { inMemoryEntries } from '../../entries/application/in-memory-entries';
import { createPostEntry, type PostEntry } from '../../entries/application/post-entry';
import { createPostProposedEntry, type PostProposedEntryDependencies } from './post-proposed-entry';

const ADA_ID = '01920000-0000-7000-8000-0000000000a1' as UserId;
const ADA: AuthContext = { userId: ADA_ID };
const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;
const FOOD = '01920000-0000-7000-8000-00000000c002' as AccountId;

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

const proposed = (amount = 9000, more: Partial<AssistantPostInput> = {}): AssistantPostInput => ({
  day: '2026-03-10',
  title: 'Lunch',
  memo: 'with Kim',
  lines: [
    { account: FOOD, side: 'debit', amount: amount as Money },
    { account: CASH, side: 'credit', amount: amount as Money },
  ],
  requestKey: 'card-1',
  ...more,
});

type Given = Partial<PostProposedEntryDependencies> & { readonly granted?: boolean };

function books({ granted = true, ...more }: Given = {}) {
  const accounts = inMemoryAccounts();
  accounts.hold(ADA_ID, [account(CASH, 'asset', 'Cash'), account(FOOD, 'expense', 'Food')]);
  const stored = inMemoryEntries();
  let sequence = 0;
  const postEntry = createPostEntry({
    entries: stored.entries,
    accounts: accounts.accounts,
    unitOfWork: stored.unitOfWork,
    newEntryId: () => `01920000-0000-7000-8000-${String((sequence += 1)).padStart(12, '0')}` as EntryId,
    now: () => new Date('2026-03-10T12:00:00Z'),
  });
  const post = createPostProposedEntry({
    access: { isGranted: () => Promise.resolve(ok(granted)) },
    available: true,
    postEntry,
    ...more,
  });
  const shown = async () => {
    const log = await stored.entries.entryLog(ADA_ID, { count: 10 });
    if (!log.ok) throw new Error(log.error.message);
    return log.value.entries.map(({ entryDate, title, memo, lines }) => ({
      entryDate,
      title,
      memo,
      lines: lines.map(({ account: held, side, amount }) => ({ account: held, side, amount })),
    }));
  };
  return { post, shown };
}

const refusing = (code: Parameters<typeof domainError>[0]): PostEntry => () =>
  Promise.resolve(err(domainError(code, 'no')));

describe('posting a Proposed entry', () => {
  it('posts the Entry the card shows', async () => {
    const { post, shown } = books();

    expect(await post(ADA, proposed())).toEqual(ok({ outcome: 'posted' }));
    expect(await shown()).toEqual([
      { entryDate: '2026-03-10', title: 'Lunch', memo: 'with Kim', lines: proposed().lines },
    ]);
  });

  it('posts one Entry when a card is sent again', async () => {
    const { post, shown } = books();

    await post(ADA, proposed());

    expect(await post(ADA, proposed())).toEqual(ok({ outcome: 'posted' }));
    expect(await shown()).toHaveLength(1);
  });

  it('posts each card on its own', async () => {
    const { post, shown } = books();

    await post(ADA, proposed());
    await post(ADA, proposed(9000, { requestKey: 'card-2' }));

    expect(await shown()).toHaveLength(2);
  });

  it('says the Entry was already posted when its key was used with other content', async () => {
    const { post, shown } = books();

    await post(ADA, proposed());

    expect(await post(ADA, proposed(9500))).toEqual(ok({ outcome: 'already_posted' }));
    expect(await shown()).toHaveLength(1);
  });

  it('refuses what the books refuse, and posts nothing', async () => {
    const { post, shown } = books();

    expect(await post(ADA, proposed(9000, { day: '2025-12-31' }))).toEqual(ok({ outcome: 'refused' }));
    expect(await shown()).toEqual([]);
  });

  it('posts nothing for a User with no access', async () => {
    const { post, shown } = books({ granted: false });

    expect(await post(ADA, proposed())).toEqual(ok({ outcome: 'no_access' }));
    expect(await shown()).toEqual([]);
  });

  it('posts nothing while the Assistant is unavailable', async () => {
    const { post, shown } = books({ available: false });

    expect(await post(ADA, proposed())).toEqual(ok({ outcome: 'unavailable' }));
    expect(await shown()).toEqual([]);
  });

  it('refuses a request from nobody', async () => {
    const reply = await books().post(SIGNED_OUT, proposed());

    expect(reply.ok ? reply.value : reply.error.code).toBe('UNAUTHENTICATED');
  });

  it('fails when access cannot be read', async () => {
    const { post, shown } = books({
      access: { isGranted: () => Promise.resolve(err(domainError('DEPENDENCY_UNAVAILABLE', 'down'))) },
    });

    expect(await post(ADA, proposed())).toEqual(err(domainError('DEPENDENCY_UNAVAILABLE', 'down')));
    expect(await shown()).toEqual([]);
  });

  it('fails, rather than refusing the card, when the books cannot be reached', async () => {
    const { post } = books({ postEntry: refusing('DEPENDENCY_UNAVAILABLE') });

    expect(await post(ADA, proposed())).toEqual(err(domainError('DEPENDENCY_UNAVAILABLE', 'no')));
  });
});
