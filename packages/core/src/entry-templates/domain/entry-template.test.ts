import { describe, expect, it } from 'vitest';
import {
  domainError,
  isErr,
  isOk,
  type AccountId,
  type AddEntryTemplateInput,
  type EntryTemplateId,
  type Money,
} from '@repo/contracts';
import { accountNames, type Account } from '../../accounts/domain/account';
import { MEMO_MAX_LENGTH, TITLE_MAX_LENGTH } from '../../entries/domain/entry';
import { makeEntryTemplate } from './entry-template';

const FOOD = '01920000-0000-7000-8000-000000000001' as AccountId;
const CASH = '01920000-0000-7000-8000-000000000002' as AccountId;
const SALARY = '01920000-0000-7000-8000-000000000003' as AccountId;
const ID = '01920000-0000-7000-8000-0000000000e1' as EntryTemplateId;

const named = (id: AccountId, name: string): Account => ({
  id,
  accountType: 'asset',
  groupId: null,
  name,
  description: null,
  position: 0,
  activeFrom: '2026-01-01',
  activeUntil: '2026-01-31',
  fixed: false,
});

const NAMES = accountNames([named(FOOD, 'Food'), named(CASH, 'Cash'), named(SALARY, 'Salary')]);

const amount = (minorUnits: number): Money => minorUnits as Money;

const LUNCH: AddEntryTemplateInput = {
  title: 'Lunch',
  memo: '',
  lines: [
    { account: FOOD, side: 'debit', amount: amount(1000) },
    { account: CASH, side: 'credit', amount: amount(1000) },
  ],
  repeat: null,
};

const made = (draft: Partial<AddEntryTemplateInput>) => makeEntryTemplate({ ...LUNCH, ...draft }, ID, NAMES);

const code = (result: ReturnType<typeof made>): string | undefined => (isErr(result) ? result.error.code : undefined);

const refusal = (result: ReturnType<typeof made>) => (isErr(result) ? result.error : undefined);

describe('makeEntryTemplate', () => {
  it('keeps a balanced template whole, trimming its Title and memo', () => {
    const result = made({ title: '  Lunch  ', memo: ' with colleagues ' });

    expect(isOk(result) && result.value).toEqual({
      id: ID,
      title: 'Lunch',
      memo: 'with colleagues',
      lines: [
        { account: FOOD, side: 'debit', amount: 1000 },
        { account: CASH, side: 'credit', amount: 1000 },
      ],
      repeat: null,
    });
  });

  it('does not refuse an Account that is not active today, since a template has no day', () => {
    expect(isOk(made({}))).toBe(true);
  });

  it('refuses a Title that is empty once trimmed', () => {
    expect(refusal(made({ title: '   ' }))).toEqual(domainError('INVALID_INPUT', 'A frequent entry needs a Title.'));
  });

  it('refuses a Title longer than an Entry Title, counting code points, and accepts one of exactly that length', () => {
    expect(refusal(made({ title: '\u{AC00}'.repeat(TITLE_MAX_LENGTH + 1) }))).toEqual(
      domainError('TITLE_TOO_LONG', 'A Title can be at most 40 characters once trimmed.'),
    );
    expect(isOk(made({ title: '\u{AC00}'.repeat(TITLE_MAX_LENGTH) }))).toBe(true);
  });

  it('refuses a memo longer than an Entry memo and accepts one of exactly that length', () => {
    expect(refusal(made({ memo: 'a'.repeat(MEMO_MAX_LENGTH + 1) }))).toEqual(
      domainError('MEMO_TOO_LONG', 'A memo can be at most 200 characters once trimmed.'),
    );
    expect(isOk(made({ memo: 'a'.repeat(MEMO_MAX_LENGTH) }))).toBe(true);
  });

  it('refuses lines with no credit, and lines with no debit', () => {
    const debits = [
      { account: FOOD, side: 'debit' as const, amount: null },
      { account: CASH, side: 'debit' as const, amount: null },
    ];
    const credits = [
      { account: FOOD, side: 'credit' as const, amount: null },
      { account: CASH, side: 'credit' as const, amount: null },
    ];

    const message = 'An entry needs at least one debit and one credit.';

    expect(refusal(made({ lines: debits }))).toEqual(domainError('INVALID_INPUT', message));
    expect(refusal(made({ lines: credits }))).toEqual(domainError('INVALID_INPUT', message));
    expect(refusal(made({ lines: [] }))).toEqual(domainError('INVALID_INPUT', message));
  });

  it('refuses a line whose Account is not one of the User\'s', () => {
    const lines = [
      { account: FOOD, side: 'debit' as const, amount: amount(10) },
      { account: 'elsewhere', side: 'credit' as const, amount: amount(10) },
    ];

    expect(code(made({ lines }))).toBe('INVALID_INPUT');
  });

  it('refuses a line whose Account is blank', () => {
    const lines = [
      { account: FOOD, side: 'debit' as const, amount: null },
      { account: '', side: 'credit' as const, amount: null },
    ];

    expect(code(made({ lines }))).toBe('INVALID_INPUT');
  });

  it('refuses an amount of zero or less, and takes one of a single minor unit', () => {
    const line = (minorUnits: number) => [
      { account: FOOD, side: 'debit' as const, amount: amount(minorUnits) },
      { account: CASH, side: 'credit' as const, amount: amount(minorUnits) },
    ];

    const message = 'An amount, when given, must be a whole number greater than zero.';

    expect(refusal(made({ lines: line(0) }))).toEqual(domainError('INVALID_AMOUNT', message));
    expect(refusal(made({ lines: line(-5) }))).toEqual(domainError('INVALID_AMOUNT', message));
    expect(isOk(made({ lines: line(1) }))).toBe(true);
  });

  it('refuses amounts that are all given and differ', () => {
    const lines = [
      { account: FOOD, side: 'debit' as const, amount: amount(1000) },
      { account: CASH, side: 'credit' as const, amount: amount(2000) },
    ];

    expect(refusal(made({ lines }))).toEqual(
      domainError('UNBALANCED', 'The debits and the credits differ.'),
    );
  });

  it('refuses amounts that add up to more than an amount can hold', () => {
    const lines = [
      { account: FOOD, side: 'debit' as const, amount: amount(Number.MAX_SAFE_INTEGER) },
      { account: CASH, side: 'debit' as const, amount: amount(Number.MAX_SAFE_INTEGER) },
      { account: SALARY, side: 'credit' as const, amount: amount(1) },
    ];

    expect(code(made({ lines }))).toBe('INVALID_INPUT');
  });

  it('does not check balance while any amount is blank', () => {
    const lines = [
      { account: FOOD, side: 'debit' as const, amount: amount(1000) },
      { account: CASH, side: 'credit' as const, amount: null },
    ];

    expect(isOk(made({ lines }))).toBe(true);
  });

  it('takes many lines on one side when the whole balances', () => {
    const lines = [
      { account: CASH, side: 'debit' as const, amount: amount(9000) },
      { account: FOOD, side: 'debit' as const, amount: amount(3500) },
      { account: SALARY, side: 'credit' as const, amount: amount(12500) },
    ];

    expect(isOk(made({ lines }))).toBe(true);
  });
});

describe('makeEntryTemplate on the repeat', () => {
  const repeatOf = (repeat: AddEntryTemplateInput['repeat']) => {
    const result = made({ repeat });
    return isErr(result) ? result.error.code : result.value.repeat;
  };
  const rule = { every: 'month', firstDay: '2026-11-30', monthEnd: true, weekend: 'after' } as const;

  it('keeps a rule whole, and none when there is none', () => {
    expect(repeatOf(rule)).toEqual(rule);
    expect(repeatOf({ ...rule, monthEnd: false })).toEqual({ ...rule, monthEnd: false });
    expect(repeatOf(null)).toBeNull();
  });

  it.each([
    ['month', '2026-11-29'],
    ['month', '2027-01-31'],
    ['year', '2028-02-29'],
    ['year', '2026-11-30'],
  ] as const)('clears the last day of the month for a %s rule from %s, which is not offered it', (every, firstDay) => {
    expect(repeatOf({ ...rule, every, firstDay })).toEqual({ ...rule, every, firstDay, monthEnd: false });
  });
});
