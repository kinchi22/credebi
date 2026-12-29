import { describe, expect, it } from 'vitest';
import { isOk, type AccountId, type EntryId, type Money } from '@repo/contracts';
import { type Account } from '../../accounts/domain/account';
import { changesEntry, makeCorrection } from './correction';
import { makeEntry, type Entry, type EntryDraft } from './entry';

const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;
const PAYABLE = '01920000-0000-7000-8000-00000000c002' as AccountId;
const EXPENSES = '01920000-0000-7000-8000-00000000c005' as AccountId;

const NAMES = new Map([
  [CASH, { id: CASH, name: 'Cash' }],
  [PAYABLE, { id: PAYABLE, name: 'Accounts payable' }],
  [EXPENSES, { id: EXPENSES, name: 'Expenses' }],
]);

const AS_POSTED: EntryDraft = {
  entryDate: '2026-09-15',
  title: 'Landlord',
  memo: 'Rent',
  lines: [
    { account: EXPENSES, side: 'debit', amount: 70000 as Money },
    { account: CASH, side: 'credit', amount: 40000 as Money },
    { account: PAYABLE, side: 'credit', amount: 30000 as Money },
  ],
};

function posted(draft: EntryDraft = AS_POSTED): Entry {
  const made = makeEntry(draft, {
    id: '01920000-0000-7000-8000-000000000001' as EntryId,
    createdAt: new Date('2026-09-15T00:30:00.000Z'),
    enteredAt: new Date('2026-09-15T00:30:00.000Z'),
  }, NAMES);
  expect(isOk(made), 'test setup built an entry that breaks a rule').toBe(true);
  return isOk(made) ? made.value : ({} as Entry);
}

const withLine = (
  index: number,
  line: Partial<EntryDraft['lines'][number]>,
): EntryDraft['lines'] =>
  AS_POSTED.lines.map((current, at) => (at === index ? { ...current, ...line } : current));

describe('changesEntry', () => {
  it('finds no change in a draft of the same day, Title, memo and lines in the same order', () => {
    expect(changesEntry({ ...AS_POSTED, lines: [...AS_POSTED.lines] }, posted())).toBe(false);
  });

  it('finds no change in a memo that differs only by surrounding whitespace', () => {
    expect(changesEntry({ ...AS_POSTED, memo: '  Rent \t' }, posted())).toBe(false);
  });

  it('finds a change in the day', () => {
    expect(changesEntry({ ...AS_POSTED, entryDate: '2026-09-16' }, posted())).toBe(true);
  });

  it('finds a change in the memo, its case included', () => {
    expect(changesEntry({ ...AS_POSTED, memo: 'Rent, June' }, posted())).toBe(true);
    expect(changesEntry({ ...AS_POSTED, memo: 'rent' }, posted())).toBe(true);
  });

  it('finds a change in clearing the memo', () => {
    expect(changesEntry({ ...AS_POSTED, memo: '' }, posted())).toBe(true);
    expect(changesEntry({ ...AS_POSTED, memo: '  ' }, posted())).toBe(true);
  });

  it('finds no change in an empty or blank memo for an Entry with no memo, and a change in writing one', () => {
    const memoLess = posted({ ...AS_POSTED, memo: '' });

    expect(changesEntry({ ...AS_POSTED, memo: '' }, memoLess)).toBe(false);
    expect(changesEntry({ ...AS_POSTED, memo: ' \t ' }, memoLess)).toBe(false);
    expect(changesEntry({ ...AS_POSTED, memo: 'Rent' }, memoLess)).toBe(true);
  });

  it('finds no change in a Title that differs only by surrounding whitespace', () => {
    expect(changesEntry({ ...AS_POSTED, title: ' Landlord \t' }, posted())).toBe(false);
  });

  it('finds a change in the Title, its case included', () => {
    expect(changesEntry({ ...AS_POSTED, title: 'Agent' }, posted())).toBe(true);
    expect(changesEntry({ ...AS_POSTED, title: 'landlord' }, posted())).toBe(true);
  });

  it('finds a change in clearing the Title', () => {
    expect(changesEntry({ ...AS_POSTED, title: '' }, posted())).toBe(true);
    expect(changesEntry({ ...AS_POSTED, title: '  ' }, posted())).toBe(true);
  });

  it('finds no change in an empty or blank Title for an Entry with no Title, and a change in giving it one', () => {
    const untitled = posted({ ...AS_POSTED, title: '' });

    expect(changesEntry({ ...AS_POSTED, title: '' }, untitled)).toBe(false);
    expect(changesEntry({ ...AS_POSTED, title: ' \t ' }, untitled)).toBe(false);
    expect(changesEntry({ ...AS_POSTED, title: 'Landlord' }, untitled)).toBe(true);
  });

  it("finds a change in a line's Account, Side or amount", () => {
    for (const lines of [
      withLine(1, { account: PAYABLE }),
      withLine(2, { side: 'debit' }),
      withLine(2, { amount: 30001 as Money }),
    ]) {
      expect(changesEntry({ ...AS_POSTED, lines }, posted())).toBe(true);
    }
  });

  it('finds a change in the same lines in another order', () => {
    const [debit, cash, payable] = AS_POSTED.lines;
    const reordered = [debit, payable, cash].filter((line) => line !== undefined);

    expect(changesEntry({ ...AS_POSTED, lines: reordered }, posted())).toBe(true);
  });

  it('finds a change in a line added or a line taken away', () => {
    const added = [
      ...AS_POSTED.lines,
      { account: CASH, side: 'credit', amount: 1 as Money } as const,
    ];

    expect(changesEntry({ ...AS_POSTED, lines: added }, posted())).toBe(true);
    expect(changesEntry({ ...AS_POSTED, lines: AS_POSTED.lines.slice(0, 2) }, posted())).toBe(
      true,
    );
  });
});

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

const ACCOUNTS: readonly Account[] = [
  account(CASH, 'asset', 'Cash'),
  account(PAYABLE, 'liability', 'Accounts payable'),
  account(EXPENSES, 'expense', 'Expenses'),
];

const IDS = {
  replacement: '01920000-0000-7000-8000-000000000002' as EntryId,
  reversal: '01920000-0000-7000-8000-000000000003' as EntryId,
};
const CORRECTED_AT = new Date('2026-10-01T09:00:00.000Z');

describe('makeCorrection', () => {
  const rewritten: EntryDraft = {
    ...AS_POSTED,
    entryDate: '2026-09-16',
    lines: withLine(0, { amount: 70001 as Money }).map((line, at) =>
      at === 1 ? { ...line, amount: 40001 as Money } : line,
    ),
  };

  it('makes a Reversal of the Entry and a replacement that keeps its Entered at', () => {
    const entry = posted();

    const made = makeCorrection(entry, rewritten, IDS, CORRECTED_AT, ACCOUNTS);

    expect(isOk(made)).toBe(true);
    if (!isOk(made)) {
      return;
    }
    expect(made.value.reversal).toMatchObject({
      id: IDS.reversal,
      reverses: entry.id,
      entryDate: entry.entryDate,
      createdAt: CORRECTED_AT,
      enteredAt: CORRECTED_AT,
    });
    expect(made.value.replacement).toMatchObject({
      id: IDS.replacement,
      entryDate: '2026-09-16',
      total: 70001,
      createdAt: CORRECTED_AT,
      enteredAt: entry.enteredAt,
    });
  });

  it('refuses a draft that changes nothing', () => {
    const made = makeCorrection(posted(), AS_POSTED, IDS, CORRECTED_AT, ACCOUNTS);

    expect(!made.ok && made.error).toMatchObject({
      code: 'INVALID_INPUT',
      message: 'A Correction must change the Entry.',
    });
  });

  it('refuses a replacement that breaks a rule of an Entry, so no Reversal is made', () => {
    const made = makeCorrection(posted(), { ...rewritten, lines: withLine(0, { amount: 1 as Money }) }, IDS, CORRECTED_AT, ACCOUNTS);

    expect(!made.ok && made.error.code).toBe('UNBALANCED');
  });
});
