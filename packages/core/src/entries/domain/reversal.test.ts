import { describe, expect, it } from 'vitest';
import { isOk, type AccountId, type EntryId, type Money } from '@repo/contracts';
import { makeEntry, type Entry } from './entry';
import { checkReversible, isReversal, makeReversal } from './reversal';

const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;
const PAYABLE = '01920000-0000-7000-8000-00000000c002' as AccountId;
const EXPENSES = '01920000-0000-7000-8000-00000000c005' as AccountId;

const NAMES = new Map([
  [CASH, { id: CASH, name: 'Cash' }],
  [PAYABLE, { id: PAYABLE, name: 'Accounts payable' }],
  [EXPENSES, { id: EXPENSES, name: 'Expenses' }],
]);

const ORIGINAL_ID = '01920000-0000-7000-8000-000000000001' as EntryId;
const REVERSAL_STAMP = {
  id: '01920000-0000-7000-8000-000000000002' as EntryId,
  createdAt: new Date('2026-10-04T09:00:00.000Z'),
  enteredAt: new Date('2026-10-04T09:00:00.000Z'),
};

function original(): Entry {
  const made = makeEntry(
    {
      entryDate: '2026-09-15',
      title: 'Landlord',
      memo: 'Rent',
      lines: [
        { account: EXPENSES, side: 'debit', amount: 70000 as Money },
        { account: CASH, side: 'credit', amount: 40000 as Money },
        { account: PAYABLE, side: 'credit', amount: 30000 as Money },
      ],
    },
    {
      id: ORIGINAL_ID,
      createdAt: new Date('2026-09-15T00:30:00.000Z'),
      enteredAt: new Date('2026-09-15T00:30:00.000Z'),
    },
    NAMES,
  );
  expect(isOk(made), 'test setup built an entry that breaks a rule').toBe(true);
  return isOk(made) ? made.value : ({} as Entry);
}

describe('makeReversal', () => {
  it('builds an Entry of the same Accounts, named, and amounts with each Side swapped, on the same day with the same Title and memo, linked to the original', () => {
    expect(makeReversal(original(), REVERSAL_STAMP)).toEqual({
      id: REVERSAL_STAMP.id,
      entryDate: '2026-09-15',
      title: 'Landlord',
      memo: 'Rent',
      lines: [
        { account: EXPENSES, accountName: 'Expenses', side: 'credit', amount: 70000 },
        { account: CASH, accountName: 'Cash', side: 'debit', amount: 40000 },
        { account: PAYABLE, accountName: 'Accounts payable', side: 'debit', amount: 30000 },
      ],
      total: 70000,
      createdAt: REVERSAL_STAMP.createdAt,
      enteredAt: REVERSAL_STAMP.enteredAt,
      reverses: ORIGINAL_ID,
    });
  });

  it('turns a credit into a debit as well as a debit into a credit', () => {
    const reversal = makeReversal(original(), REVERSAL_STAMP);

    expect(makeReversal(reversal, REVERSAL_STAMP).lines).toEqual(original().lines);
  });
});

describe('checkReversible', () => {
  it('lets an Entry nothing has reversed be reversed', () => {
    expect(checkReversible(original(), false)).toEqual({ ok: true, value: undefined });
  });

  it('refuses an Entry that is reversed already, naming it', () => {
    const refused = checkReversible(original(), true);

    expect(!refused.ok && refused.error).toEqual({
      code: 'CONFLICT',
      message: `Entry ${ORIGINAL_ID} is reversed already.`,
    });
  });

  it('refuses a Reversal, whether or not it is reversed', () => {
    const reversal = makeReversal(original(), REVERSAL_STAMP);

    for (const reversed of [false, true]) {
      const refused = checkReversible(reversal, reversed);
      expect(!refused.ok && refused.error).toEqual({
        code: 'CONFLICT',
        message: `Entry ${REVERSAL_STAMP.id} is a Reversal, and a Reversal is never reversed.`,
      });
    }
  });
});

describe('isReversal', () => {
  it('tells a Reversal from the Entry it reverses', () => {
    expect(isReversal(makeReversal(original(), REVERSAL_STAMP))).toBe(true);
    expect(isReversal(original())).toBe(false);
  });
});
