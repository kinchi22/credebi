import { describe, expect, it } from 'vitest';
import { ENTRY_FORM_FIELDS, type AccountId, type ChartOutput, type Money, type ProposedEntry, type SubmittedFields } from '@repo/contracts';
import { cardEditOf, editableCard, totalOf } from './card-edit';

const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;
const FOOD = '01920000-0000-7000-8000-00000000c002' as AccountId;

const account = (id: AccountId, name: string) => ({
  id,
  accountType: 'asset' as const,
  groupId: null,
  name,
  description: null,
  activeFrom: '2026-01-01',
  activeUntil: null,
  fixed: false,
});

const chart: ChartOutput = [
  { kind: 'account', account: account(CASH, 'Cash') },
  { kind: 'account', account: account(FOOD, 'Food') },
];

const card: ProposedEntry = {
  day: '2026-03-10',
  title: 'Lunch',
  memo: 'with Kim',
  requestKey: 'card-1',
  lines: [
    { account: FOOD, accountName: 'Food', side: 'debit', amount: 9000 as Money },
    { account: CASH, accountName: 'Cash', side: 'credit', amount: 9000 as Money },
  ],
};

const fields = (more: { readonly day?: string; readonly memo?: string; readonly paid?: string } = {}): SubmittedFields => {
  const values: Record<string, readonly string[]> = {
    [ENTRY_FORM_FIELDS.entryFormMode]: ['multi-line'],
    [ENTRY_FORM_FIELDS.entryDate]: [more.day ?? '2026-03-09'],
    [ENTRY_FORM_FIELDS.title]: ['  Dinner '],
    [ENTRY_FORM_FIELDS.memo]: [more.memo ?? 'edited'],
    [ENTRY_FORM_FIELDS.account]: [FOOD, CASH],
    [ENTRY_FORM_FIELDS.side]: ['debit', 'credit'],
    [ENTRY_FORM_FIELDS.amount]: ['9500', more.paid ?? '9500'],
  };
  return { get: (name) => values[name]?.[0] ?? null, getAll: (name) => values[name] ?? [] };
};

describe('a card in the entry form', () => {
  it('fills the form with what the card shows and the total of its debits', () => {
    expect(editableCard(card)).toEqual({
      entryDate: '2026-03-10',
      title: 'Lunch',
      memo: 'with Kim',
      lines: card.lines,
      total: 9000,
    });
  });

  it('totals the debit side alone', () => {
    const paid = { account: CASH, accountName: 'Cash', side: 'credit' as const, amount: 1 as Money };

    expect(totalOf([...card.lines, paid])).toBe(9000);
  });

  it('refuses a card whose total is too large to add up', () => {
    const most = Number.MAX_SAFE_INTEGER as Money;
    const line = { account: FOOD, accountName: 'Food', side: 'debit' as const, amount: most };

    expect(() => editableCard({ ...card, lines: [line, line] })).toThrow(/./);
  });

  it('takes what was saved, keeping the Request key', () => {
    expect(cardEditOf(card, fields(), chart)).toEqual({
      answer: { outcome: 'saved' },
      edited: {
        ...card,
        day: '2026-03-09',
        title: 'Dinner',
        memo: 'edited',
        lines: [
          { account: FOOD, accountName: 'Food', side: 'debit', amount: 9500 },
          { account: CASH, accountName: 'Cash', side: 'credit', amount: 9500 },
        ],
      },
    });
  });

  it.each([
    ['does not balance', fields({ paid: '9000' }), 'UNBALANCED'],
    ['has a memo too long', fields({ memo: 'x'.repeat(201) }), 'MEMO_TOO_LONG'],
    ['has an Account not active on its day', fields({ day: '2025-12-31' }), 'INVALID_INPUT'],
    ['has no day', fields({ day: '' }), 'INVALID_INPUT'],
  ])('refuses one that %s, changing nothing', (_, submitted, code) => {
    expect(cardEditOf(card, submitted, chart)).toEqual({ answer: { outcome: 'rejected', code } });
  });
});
