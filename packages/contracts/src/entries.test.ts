import { describe, expect, it } from 'vitest';
import {
  assetsAndLiabilitiesSchema,
  assetsAndLiabilitiesTrendSchema,
  accountTrendSchema,
  deleteEntriesInputSchema,
  editEntriesInputSchema,
  editedEntriesSchema,
  deleteEntryInputSchema,
  refusedEntriesSchema,
  editEntryInputSchema,
  entryDateSchema,
  entryIdSchema,
  entryLineSchema,
  entryLogInputSchema,
  entryLogSchema,
  loggedEntrySchema,
  incomeStatementSchema,
  offeredTitleSchema,
  parseEntryForm,
  parseMultiLineEntryForm,
  parseTwoLineEntryForm,
  parseAssetsAndLiabilitiesQuery,
  parseMonthRangeQuery,
  parseIncomeStatementQuery,
  parseSearchQuery,
  correctEntryInputSchema,
  createEntryInputSchema,
  REQUEST_KEY_MAX_LENGTH,
  addEntryInputSchema,
  addedEntrySchema,
  postEntryInputSchema,
  postedEntrySchema,
  searchCriteriaSchema,
  searchCursorSchema,
  searchPageInputSchema,
  searchPageSchema,
  sideSchema,
  toAssetsAndLiabilities,
  toAssetsAndLiabilitiesTrend,
  toIncomeStatementTrend,
  parseTrendUnitQuery,
  incomeStatementTrendQuerySchema,
  incomeStatementTrendSchema,
  toIncomeStatement,
  toLoggedEntry,
  toPostedEntry,
  type EntryId,
  type SubmittedFields,
} from './entries';
import { type AccountGroupId, type AccountId } from './accounts';
import { type Money } from './money';
import { isErr, isOk } from './result';

const ENTRY_ID = '01920000-0000-7000-8000-000000000001' as EntryId;
const CREATED_AT = new Date('2026-09-15T09:30:00+09:00');
const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;
const SALES = '01920000-0000-7000-8000-00000000c004' as AccountId;
const EXPENSES = '01920000-0000-7000-8000-00000000c005' as AccountId;
const NOWHERE = '01920000-0000-7000-8000-00000000dead' as AccountId;

describe('entryIdSchema', () => {
  it('accepts a uuid v7', () => {
    expect(entryIdSchema.parse(ENTRY_ID)).toBe(ENTRY_ID);
  });

  it('rejects a uuid v4, which does not sort by creation time', () => {
    expect(entryIdSchema.safeParse('9b2f6d1e-3c4a-4f5b-8a6d-7e8f9a0b1c2d').success).toBe(false);
  });
});

describe('sideSchema', () => {
  it('accepts both directions a line can take', () => {
    expect(sideSchema.parse('debit')).toBe('debit');
    expect(sideSchema.parse('credit')).toBe('credit');
  });

  it('rejects anything else, so a sign cannot stand in for a side', () => {
    expect(sideSchema.safeParse('-').success).toBe(false);
  });
});

describe('entryDateSchema', () => {
  it('accepts a calendar day', () => {
    expect(entryDateSchema.parse('2026-09-15')).toBe('2026-09-15');
  });

  it('rejects an instant, because a day has no time in it', () => {
    expect(entryDateSchema.safeParse('2026-09-15T00:00:00Z').success).toBe(false);
  });

  it('rejects a day no calendar has', () => {
    expect(entryDateSchema.safeParse('2026-02-30').success).toBe(false);
  });
});

describe('entryLineSchema', () => {
  it('carries an account, a side and an amount', () => {
    expect(entryLineSchema.parse({ account: CASH, side: 'credit', amount: 12500 })).toEqual({
      account: CASH,
      side: 'credit',
      amount: 12500,
    });
  });

  it('refuses a line with no side, or with an amount that is not whole', () => {
    expect(entryLineSchema.safeParse({ account: CASH, amount: 12500 }).success).toBe(false);
    expect(
      entryLineSchema.safeParse({ account: CASH, side: 'credit', amount: 12.5 }).success,
    ).toBe(false);
  });
});

describe('deleteEntryInputSchema', () => {
  it('carries the id of the Entry to delete', () => {
    expect(deleteEntryInputSchema.parse({ id: ENTRY_ID })).toEqual({ id: ENTRY_ID });
  });

  it('refuses an input whose id is missing or not an Entry id', () => {
    expect(deleteEntryInputSchema.safeParse({}).success).toBe(false);
    expect(deleteEntryInputSchema.safeParse({ id: 'not-an-id' }).success).toBe(false);
  });
});

describe('deleteEntriesInputSchema', () => {
  it('carries the ids of the Entries to delete', () => {
    expect(deleteEntriesInputSchema.parse({ ids: [ENTRY_ID] })).toEqual({ ids: [ENTRY_ID] });
  });

  it('refuses an empty list, an id that is not an Entry id, and a missing list', () => {
    expect(deleteEntriesInputSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(deleteEntriesInputSchema.safeParse({ ids: ['not-an-id'] }).success).toBe(false);
    expect(deleteEntriesInputSchema.safeParse({}).success).toBe(false);
  });
});

describe('editEntriesInputSchema', () => {
  it.each([[{ title: 'Grocer' }], [{ memo: '' }], [{ title: '', memo: 'Paper' }], [{ entryDate: '2026-08-20' }]])(
    'carries the ids and the change %o',
    (change) => {
      expect(editEntriesInputSchema.parse({ ids: [ENTRY_ID], change })).toStrictEqual({ ids: [ENTRY_ID], change });
    },
  );

  it('carries an Account to replace and the one that replaces it', () => {
    const change = { accountReplacement: { from: ENTRY_ID, to: ENTRY_ID } };

    expect(editEntriesInputSchema.parse({ ids: [ENTRY_ID], change })).toStrictEqual({ ids: [ENTRY_ID], change });
  });

  it.each([[{ from: ENTRY_ID }], [{ to: ENTRY_ID }], [{ from: ENTRY_ID, to: 'Cafe' }]])(
    'refuses the Account replacement %o',
    (accountReplacement) => {
      expect(editEntriesInputSchema.safeParse({ ids: [ENTRY_ID], change: { accountReplacement } }).success).toBe(false);
    },
  );

  it.each(['', '2026-02-30', '20260820'])('refuses %j as the calendar day', (entryDate) => {
    expect(editEntriesInputSchema.safeParse({ ids: [ENTRY_ID], change: { entryDate } }).success).toBe(false);
  });

  it('refuses an empty list, an id that is not an Entry id, and a change that leaves everything unchanged', () => {
    expect(editEntriesInputSchema.safeParse({ ids: [], change: { memo: 'Paper' } }).success).toBe(false);
    expect(editEntriesInputSchema.safeParse({ ids: ['not-an-id'], change: { memo: 'Paper' } }).success).toBe(false);
    expect(editEntriesInputSchema.safeParse({ ids: [ENTRY_ID], change: {} }).success).toBe(false);
    expect(editEntriesInputSchema.safeParse({ ids: [ENTRY_ID], change: { memo: undefined } }).success).toBe(false);
    expect(editEntriesInputSchema.safeParse({ ids: [ENTRY_ID] }).success).toBe(false);
  });
});

describe('editedEntriesSchema', () => {
  it('carries the Accounts a refused Entry names that are not active on its day', () => {
    const refused = [{ id: ENTRY_ID, code: 'INVALID_INPUT', inactive: ['Old wallet', 'Coin jar'] }];

    expect(editedEntriesSchema.parse({ changed: 0, refused })).toStrictEqual({ changed: 0, refused });
  });

  it('carries that a refused Entry would have one Account on both Sides', () => {
    const refused = [{ id: ENTRY_ID, code: 'INVALID_INPUT', meetsOnBothSides: true }];

    expect(editedEntriesSchema.parse({ changed: 0, refused })).toStrictEqual({ changed: 0, refused });
  });

  it('carries how many Entries changed, which is never a negative or a part of one', () => {
    expect(editedEntriesSchema.parse({ changed: 0, refused: [] })).toEqual({ changed: 0, refused: [] });
    expect(editedEntriesSchema.safeParse({ changed: -1, refused: [] }).success).toBe(false);
    expect(editedEntriesSchema.safeParse({ changed: 1.5, refused: [] }).success).toBe(false);
  });

  it('carries each refused Entry id with its error code', () => {
    const refused = { changed: 0, refused: [{ id: ENTRY_ID, code: 'NOT_FOUND' }] };

    expect(editedEntriesSchema.parse(refused)).toEqual(refused);
    expect(editedEntriesSchema.safeParse({ changed: 0 }).success).toBe(false);
  });
});

describe('refusedEntriesSchema', () => {
  it('carries each refused Entry id with its error code', () => {
    const refused = { refused: [{ id: ENTRY_ID, code: 'CONFLICT' }] };

    expect(refusedEntriesSchema.parse(refused)).toEqual(refused);
  });

  it('refuses an id that is not an Entry id and a code that is not a domain error code', () => {
    expect(refusedEntriesSchema.safeParse({ refused: [{ id: 'x', code: 'CONFLICT' }] }).success).toBe(false);
    expect(refusedEntriesSchema.safeParse({ refused: [{ id: ENTRY_ID, code: 'NOPE' }] }).success).toBe(false);
  });
});

describe('addEntryInputSchema', () => {
  const input = { entryDate: '2026-09-15', title: 'Stationers', memo: '', lines: [] };

  it('takes an Entry as not confirmed unless it says so', () => {
    expect(addEntryInputSchema.parse(input)).toEqual({ ...input, confirmedRepeat: false });
  });

  it('keeps the confirmation of a Repeated Entry', () => {
    expect(addEntryInputSchema.parse({ ...input, confirmedRepeat: true })).toEqual({
      ...input,
      confirmedRepeat: true,
    });
  });
});

describe('addedEntrySchema', () => {
  const entry = {
    id: '01920000-0000-7000-8000-000000000001',
    entryDate: '2026-09-15',
    title: 'Stationers',
    memo: '',
    lines: [],
    total: 12500,
    createdAt: '2026-09-15T00:30:00.000Z',
  };

  it.each(['posted', 'repeated'])('answers an Entry as %s', (outcome) => {
    expect(addedEntrySchema.parse({ outcome, entry })).toEqual({ outcome, entry });
  });

  it('refuses an answer with no outcome or no Entry', () => {
    expect(addedEntrySchema.safeParse({ entry }).success).toBe(false);
    expect(addedEntrySchema.safeParse({ outcome: 'posted' }).success).toBe(false);
  });
});

describe('postEntryInputSchema', () => {
  const input = {
    entryDate: '2026-09-15',
    title: 'Stationers',
    memo: 'Office supplies',
    lines: [{ account: CASH, side: 'credit', amount: 12500 }],
  };

  it('carries a day, a Title, a memo and the lines', () => {
    expect(postEntryInputSchema.parse(input)).toEqual(input);
  });

  it('carries an empty Title', () => {
    expect(postEntryInputSchema.parse({ ...input, title: '' })).toEqual({ ...input, title: '' });
  });

  it('carries an empty memo', () => {
    expect(postEntryInputSchema.parse({ ...input, memo: '' })).toEqual({ ...input, memo: '' });
  });

  it('refuses a Title that is not one string', () => {
    expect(postEntryInputSchema.safeParse({ ...input, title: ['Salary'] }).success).toBe(false);
  });

  it('refuses an input missing its lines, its day or its Title', () => {
    expect(postEntryInputSchema.safeParse({ ...input, lines: undefined }).success).toBe(false);
    expect(postEntryInputSchema.safeParse({ ...input, title: undefined }).success).toBe(false);
    expect(postEntryInputSchema.safeParse({ ...input, entryDate: undefined }).success).toBe(false);
  });
});

describe('correctEntryInputSchema', () => {
  const id = '01920000-0000-7000-8000-000000000001';
  const lines = [{ account: CASH, side: 'credit', amount: 12500 }];

  it('carries the Entry id with the fields of a post, an absent Title and memo being empty', () => {
    expect(correctEntryInputSchema.parse({ id, entryDate: '2026-09-15', lines })).toEqual({
      id,
      entryDate: '2026-09-15',
      title: '',
      memo: '',
      lines,
    });
  });

  it('drops a Request key and refuses an id that is not a uuid', () => {
    expect(correctEntryInputSchema.parse({ id, entryDate: '2026-09-15', lines, requestKey: 'k' })).not.toHaveProperty(
      'requestKey',
    );
    expect(correctEntryInputSchema.safeParse({ id: 'coffee', entryDate: '2026-09-15', lines }).success).toBe(false);
  });
});

describe('createEntryInputSchema', () => {
  const input = {
    entryDate: '2026-09-15',
    title: 'Stationers',
    memo: 'Office supplies',
    lines: [{ account: CASH, side: 'credit', amount: 12500 }],
  };

  it('carries a day, a Title, a memo and the lines', () => {
    expect(createEntryInputSchema.parse(input)).toEqual(input);
  });

  it('takes an absent Title and memo as empty', () => {
    expect(createEntryInputSchema.parse({ entryDate: input.entryDate, lines: input.lines })).toEqual({
      ...input,
      title: '',
      memo: '',
    });
  });

  it('refuses an input missing its lines or its day', () => {
    expect(createEntryInputSchema.safeParse({ ...input, lines: undefined }).success).toBe(false);
    expect(createEntryInputSchema.safeParse({ ...input, entryDate: undefined }).success).toBe(false);
  });

  it('refuses a Title or memo that is not one string', () => {
    expect(createEntryInputSchema.safeParse({ ...input, title: ['Salary'] }).success).toBe(false);
    expect(createEntryInputSchema.safeParse({ ...input, memo: 7 }).success).toBe(false);
  });

  it('keeps the Request key it is given', () => {
    const keyed = { ...input, requestKey: 'coffee-2026-09-15' };

    expect(createEntryInputSchema.parse(keyed)).toEqual(keyed);
  });

  it('keeps a Request key as long as a key may be', () => {
    const requestKey = 'k'.repeat(REQUEST_KEY_MAX_LENGTH);

    expect(createEntryInputSchema.parse({ ...input, requestKey }).requestKey).toBe(requestKey);
  });

  it('refuses a Request key that is empty, too long or not one string', () => {
    for (const requestKey of ['', 'k'.repeat(REQUEST_KEY_MAX_LENGTH + 1), 7, ['key']]) {
      expect(createEntryInputSchema.safeParse({ ...input, requestKey }).success).toBe(false);
    }
  });
});

describe('editEntryInputSchema', () => {
  const input = {
    id: ENTRY_ID,
    entryDate: '2026-09-15',
    title: 'Stationers',
    memo: 'Office supplies',
    lines: [{ account: CASH, side: 'credit', amount: 12500 }],
  };

  it('carries the id of the Entry to edit and the Entry draft that replaces it', () => {
    expect(editEntryInputSchema.parse(input)).toEqual(input);
  });

  it('carries an empty memo', () => {
    expect(editEntryInputSchema.parse({ ...input, memo: '' })).toEqual({ ...input, memo: '' });
  });

  it('carries an empty Title, and refuses an input with no Title', () => {
    expect(editEntryInputSchema.parse({ ...input, title: '' })).toEqual({ ...input, title: '' });
    expect(editEntryInputSchema.safeParse({ ...input, title: undefined }).success).toBe(false);
  });

  it('refuses an input whose id is missing or not an Entry id, or whose draft is incomplete', () => {
    expect(editEntryInputSchema.safeParse({ ...input, id: undefined }).success).toBe(false);
    expect(editEntryInputSchema.safeParse({ ...input, id: 'not-an-id' }).success).toBe(false);
    expect(editEntryInputSchema.safeParse({ ...input, lines: undefined }).success).toBe(false);
  });
});

describe('toPostedEntry', () => {
  const entry = {
    id: ENTRY_ID,
    entryDate: '2026-09-15',
    title: 'Stationers',
    memo: 'Office supplies',
    lines: [
      {
        account: EXPENSES,
        accountName: 'Expenses',
        side: 'debit',
        amount: 12500 as Money,
        lineNumber: 1,
      },
      { account: CASH, accountName: 'Cash', side: 'credit', amount: 12500 as Money, lineNumber: 2 },
    ],
    total: 12500 as Money,
    createdAt: CREATED_AT,
  } as const;

  it('carries the entry field by field, and its lines in order with their Account names', () => {
    expect(toPostedEntry(entry)).toEqual({
      id: ENTRY_ID,
      entryDate: '2026-09-15',
      title: 'Stationers',
      memo: 'Office supplies',
      lines: [
        { account: EXPENSES, accountName: 'Expenses', side: 'debit', amount: 12500 },
        { account: CASH, accountName: 'Cash', side: 'credit', amount: 12500 },
      ],
      total: 12500,
      createdAt: '2026-09-15T00:30:00.000Z',
    });
  });

  it('produces a value the contract itself accepts', () => {
    expect(postedEntrySchema.safeParse(toPostedEntry(entry)).success).toBe(true);
  });

  it('is a contract that refuses an entry missing its total, its instant or its Title', () => {
    const posted = toPostedEntry(entry);

    expect(postedEntrySchema.safeParse({ ...posted, title: undefined }).success).toBe(false);
    expect(postedEntrySchema.safeParse({ ...posted, title: '' }).success).toBe(true);
    expect(postedEntrySchema.safeParse({ ...posted, total: undefined }).success).toBe(false);
    expect(postedEntrySchema.safeParse({ ...posted, createdAt: undefined }).success).toBe(false);
  });

  it('is a contract whose lines name each Account by its id, and carry its name', () => {
    const [line] = toPostedEntry(entry).lines;
    const withLine = (changed: object): unknown => ({ ...toPostedEntry(entry), lines: [changed] });

    expect(postedEntrySchema.safeParse(withLine({ ...line })).success).toBe(true);
    expect(postedEntrySchema.safeParse(withLine({ ...line, account: 'expense' })).success).toBe(
      false,
    );
    expect(
      postedEntrySchema.safeParse(withLine({ ...line, accountName: undefined })).success,
    ).toBe(false);
  });
});

type Fields = Readonly<Record<string, string | readonly string[]>>;

function submitted(fields: Fields): SubmittedFields {
  const values = (name: string): readonly string[] => {
    const value = fields[name];
    if (value === undefined) return [];
    return typeof value === 'string' ? [value] : value;
  };
  return { get: (name) => values(name)[0] ?? null, getAll: values };
}

const BALANCED: Fields = {
  entryDate: '2026-09-15',
  title: 'Stationers',
  memo: 'Office supplies',
  account: [EXPENSES, CASH],
  side: ['debit', 'credit'],
  amount: ['12500', '12500'],
};

type FormParse = typeof parseEntryForm;

const expectRefusedBy = (parse: FormParse, fields: Fields): void => {
  const result = parse(submitted(fields));

  expect(isErr(result)).toBe(true);
  if (!isErr(result)) return;
  expect(result.error.code).toBe('INVALID_INPUT');
  expect(result.error.message).toContain('entry form');
};

const expectRefused = (fields: Fields): void => {
  expectRefusedBy(parseMultiLineEntryForm, fields);
};

describe('parseMultiLineEntryForm', () => {
  it('reads the day, the Title, the memo, and one line per position', () => {
    const result = parseMultiLineEntryForm(submitted(BALANCED));

    expect(isOk(result)).toBe(true);
    if (!isOk(result)) return;
    expect(result.value).toEqual({
      entryDate: '2026-09-15',
      title: 'Stationers',
      memo: 'Office supplies',
      lines: [
        { account: EXPENSES, side: 'debit', amount: 12500 },
        { account: CASH, side: 'credit', amount: 12500 },
      ],
    });
  });

  it('leaves the rules to the domain: an unbalanced, unknown-account form still parses', () => {
    const result = parseMultiLineEntryForm(
      submitted({ ...BALANCED, account: [NOWHERE, CASH], amount: ['12500', '12000'] }),
    );

    expect(isOk(result)).toBe(true);
    if (!isOk(result)) return;
    expect(result.value.lines.map((line) => [line.account, line.amount])).toEqual([
      [NOWHERE, 12500],
      [CASH, 12000],
    ]);
  });

  it('reads leading zeros as the number they spell', () => {
    const result = parseMultiLineEntryForm(submitted({ ...BALANCED, amount: ['012500', '12500'] }));

    expect(isOk(result)).toBe(true);
    if (!isOk(result)) return;
    expect(result.value.lines[0]?.amount).toBe(12500);
  });

  it('refuses a line missing one of its fields, rather than dropping it', () => {
    expectRefused({ ...BALANCED, side: ['debit'] });
    expectRefused({ ...BALANCED, account: [EXPENSES] });
    expectRefused({ ...BALANCED, amount: ['12500'] });
  });

  it('reads an empty memo box as an empty memo', () => {
    const result = parseMultiLineEntryForm(submitted({ ...BALANCED, memo: '' }));

    expect(isOk(result) && result.value.memo).toBe('');
  });

  it('reads an empty Title box as an empty Title, and a Title as typed', () => {
    const empty = parseMultiLineEntryForm(submitted({ ...BALANCED, title: '' }));
    const typed = parseMultiLineEntryForm(submitted({ ...BALANCED, title: ' sTarBucks ' }));

    expect(isOk(empty) && empty.value.title).toBe('');
    expect(isOk(typed) && typed.value.title).toBe(' sTarBucks ');
  });

  it('refuses a form with no date, no Title or no memo field', () => {
    expectRefused({ ...BALANCED, entryDate: [] });
    expectRefused({ ...BALANCED, title: [] });
    expectRefused({ ...BALANCED, memo: [] });
  });

  it('refuses a date that is not a calendar day', () => {
    expectRefused({ ...BALANCED, entryDate: '15/09/2026' });
  });

  it('refuses a side that is not debit or credit', () => {
    expectRefused({ ...BALANCED, side: ['debit', 'minus'] });
  });


  it.each([
    ['grouped', '12,500'],
    ['decimal', '12500.00'],
    ['signed', '-12500'],
    ['led by something else', 'x12500'],
    ['trailed by something else', '12500x'],
    ['blank', ''],
    ['past the safe integer range', '9007199254740992'],
  ])('refuses an amount that is %s', (_, amount) => {
    expectRefused({ ...BALANCED, amount: [amount, '12500'] });
  });
});

const TWO_LINE: Fields = {
  entryDate: '2026-09-15',
  title: 'Stationers',
  memo: 'Office supplies',
  debitAccount: EXPENSES,
  creditAccount: CASH,
  amount: '12500',
};

const expectTwoLineRefused = (fields: Fields): void => {
  expectRefusedBy(parseTwoLineEntryForm, fields);
};

const withoutField = (fields: Fields, name: string): Fields =>
  Object.fromEntries(Object.entries(fields).filter(([key]) => key !== name));

describe('parseTwoLineEntryForm', () => {
  it('reads one debit line and one credit line of the one amount', () => {
    const result = parseTwoLineEntryForm(submitted(TWO_LINE));

    expect(isOk(result)).toBe(true);
    if (!isOk(result)) return;
    expect(result.value).toEqual({
      entryDate: '2026-09-15',
      title: 'Stationers',
      memo: 'Office supplies',
      lines: [
        { account: EXPENSES, side: 'debit', amount: 12500 },
        { account: CASH, side: 'credit', amount: 12500 },
      ],
    });
  });

  it('produces an input the post-entry contract accepts', () => {
    const result = parseTwoLineEntryForm(submitted(TWO_LINE));

    expect(isOk(result)).toBe(true);
    if (!isOk(result)) return;
    expect(postEntryInputSchema.safeParse(result.value).success).toBe(true);
  });

  it('allows the same Account on both sides', () => {
    const result = parseTwoLineEntryForm(
      submitted({ ...TWO_LINE, debitAccount: CASH, creditAccount: CASH }),
    );

    expect(isOk(result)).toBe(true);
    if (!isOk(result)) return;
    expect(result.value.lines.map((line) => [line.account, line.side])).toEqual([
      [CASH, 'debit'],
      [CASH, 'credit'],
    ]);
  });

  it('leaves the rules to the domain: an unknown Account still parses', () => {
    const result = parseTwoLineEntryForm(submitted({ ...TWO_LINE, creditAccount: NOWHERE }));

    expect(isOk(result)).toBe(true);
    if (!isOk(result)) return;
    expect(result.value.lines[1]?.account).toBe(NOWHERE);
  });

  it('reads an empty memo box as an empty memo', () => {
    const result = parseTwoLineEntryForm(submitted({ ...TWO_LINE, memo: '' }));

    expect(isOk(result) && result.value.memo).toBe('');
  });

  it('reads an empty Title box as an empty Title, and a Title as typed', () => {
    const empty = parseTwoLineEntryForm(submitted({ ...TWO_LINE, title: '' }));
    const typed = parseTwoLineEntryForm(submitted({ ...TWO_LINE, title: ' sTarBucks ' }));

    expect(isOk(empty) && empty.value.title).toBe('');
    expect(isOk(typed) && typed.value.title).toBe(' sTarBucks ');
  });

  it.each(['entryDate', 'title', 'memo', 'debitAccount', 'creditAccount', 'amount'])(
    'refuses a form missing its %s',
    (name) => {
      expectTwoLineRefused(withoutField(TWO_LINE, name));
    },
  );

  it('refuses a date that is not a calendar day', () => {
    expectTwoLineRefused({ ...TWO_LINE, entryDate: '15/09/2026' });
  });


  it.each([
    ['grouped', '12,500'],
    ['decimal', '12500.00'],
    ['signed', '-12500'],
    ['blank', ''],
    ['past the safe integer range', '9007199254740992'],
  ])('refuses an amount that is %s', (_, amount) => {
    expectTwoLineRefused({ ...TWO_LINE, amount });
  });
});

describe('parseEntryForm', () => {
  it('reads a Two-line mode form as one debit and one credit line', () => {
    const result = parseEntryForm(submitted({ ...TWO_LINE, entryFormMode: 'two-line' }));

    expect(isOk(result)).toBe(true);
    if (!isOk(result)) return;
    expect(result.value.lines).toEqual([
      { account: EXPENSES, side: 'debit', amount: 12500 },
      { account: CASH, side: 'credit', amount: 12500 },
    ]);
  });

  it('reads a Multi-line mode form one line per position', () => {
    const result = parseEntryForm(
      submitted({
        ...BALANCED,
        amount: ['12500', '12000'],
        entryFormMode: 'multi-line',
      }),
    );

    expect(isOk(result)).toBe(true);
    if (!isOk(result)) return;
    expect(result.value.lines.map((line) => line.amount)).toEqual([12500, 12000]);
  });

  it('reads each form only by its own mode', () => {
    expectRefusedBy(parseEntryForm, {
      ...TWO_LINE,
      entryFormMode: 'multi-line',
    });
    expectRefusedBy(parseEntryForm, { ...BALANCED, entryFormMode: 'two-line' });
  });

  it('refuses a form that names no Entry form mode, or one that does not exist', () => {
    expectRefusedBy(parseEntryForm, TWO_LINE);
    expectRefusedBy(parseEntryForm, {
      ...TWO_LINE,
      entryFormMode: 'three-line',
    });
  });
});

describe('searchCriteriaSchema', () => {
  it('accepts a range of calendar days', () => {
    expect(searchCriteriaSchema.parse({ from: '2026-06-01', to: '2026-06-30' })).toEqual({
      from: '2026-06-01',
      to: '2026-06-30',
    });
  });

  it('accepts either end of a range on its own, and neither', () => {
    expect(searchCriteriaSchema.safeParse({ from: '2026-06-01' }).success).toBe(true);
    expect(searchCriteriaSchema.safeParse({ to: '2026-06-30' }).success).toBe(true);
    expect(searchCriteriaSchema.safeParse({}).success).toBe(true);
  });

  it('rejects an end that is not a calendar day', () => {
    expect(searchCriteriaSchema.safeParse({ from: '01/06/2026' }).success).toBe(false);
    expect(searchCriteriaSchema.safeParse({ to: '2026-06-31' }).success).toBe(false);
  });

  it('leaves the rule between the ends to the domain: a reversed range parses', () => {
    expect(searchCriteriaSchema.safeParse({ from: '2026-06-30', to: '2026-06-01' }).success).toBe(
      true,
    );
  });

  it('accepts an Account beside the range, and without it', () => {
    expect(
      searchCriteriaSchema.parse({ from: '2026-06-01', to: '2026-06-30', account: CASH }),
    ).toEqual({ from: '2026-06-01', to: '2026-06-30', account: CASH });
    expect(searchCriteriaSchema.safeParse({ account: CASH }).success).toBe(true);
  });

  it('leaves which Accounts exist to the domain: an Account of no chart parses', () => {
    expect(searchCriteriaSchema.safeParse({ account: NOWHERE }).success).toBe(true);
    expect(searchCriteriaSchema.safeParse({ account: 'cash' }).success).toBe(true);
  });

  it('refuses an Account that is not one Account id', () => {
    expect(searchCriteriaSchema.safeParse({ account: [CASH, SALES] }).success).toBe(false);
  });

  it('accepts a memo term beside the other criteria, and without them', () => {
    expect(
      searchCriteriaSchema.parse({ from: '2026-06-01', account: CASH, memo: 'rent' }),
    ).toEqual({ from: '2026-06-01', account: CASH, memo: 'rent' });
    expect(searchCriteriaSchema.safeParse({ memo: 'rent' }).success).toBe(true);
  });

  it('leaves what a term may hold to the domain: whitespace and a wildcard parse', () => {
    expect(searchCriteriaSchema.safeParse({ memo: '   ' }).success).toBe(true);
    expect(searchCriteriaSchema.safeParse({ memo: '100%' }).success).toBe(true);
  });

  it('refuses a memo term that is not one string', () => {
    expect(searchCriteriaSchema.safeParse({ memo: ['rent', 'fuel'] }).success).toBe(false);
  });

  it('accepts a Title beside the other criteria, leaving its length and spaces to the domain', () => {
    expect(
      searchCriteriaSchema.parse({ from: '2026-06-01', account: CASH, title: 'Rent', memo: 'june' }),
    ).toEqual({ from: '2026-06-01', account: CASH, title: 'Rent', memo: 'june' });
    expect(searchCriteriaSchema.safeParse({ title: '  ' }).success).toBe(true);
    expect(searchCriteriaSchema.safeParse({ title: 'T'.repeat(41) }).success).toBe(true);
  });

  it('refuses a Title that is not one string', () => {
    expect(searchCriteriaSchema.safeParse({ title: ['Rent', 'Fuel'] }).success).toBe(false);
  });
});

describe('parseSearchQuery', () => {
  it('reads both ends of a range out of the query', () => {
    const criteria = parseSearchQuery({ from: '2026-06-01', to: '2026-06-30' });

    expect(isOk(criteria)).toBe(true);
    if (!isOk(criteria)) return;
    expect(criteria.value).toEqual({ from: '2026-06-01', to: '2026-06-30' });
  });

  it('reads a query with no parameters as no criterion at all', () => {
    const criteria = parseSearchQuery({});

    expect(isOk(criteria)).toBe(true);
    if (!isOk(criteria)) return;
    expect(criteria.value.from).toBeUndefined();
    expect(criteria.value.to).toBeUndefined();
  });

  it('reads an empty parameter as an absent criterion, not as an empty day', () => {
    const criteria = parseSearchQuery({ from: '', to: '2026-06-30' });

    expect(isOk(criteria)).toBe(true);
    if (!isOk(criteria)) return;
    expect(criteria.value.from).toBeUndefined();
    expect(criteria.value.to).toBe('2026-06-30');
  });

  it('reads the Account out of the query, beside the range', () => {
    const criteria = parseSearchQuery({ from: '2026-06-01', account: CASH });

    expect(isOk(criteria) && criteria.value).toEqual({ from: '2026-06-01', account: CASH });
  });

  it('reads an empty Account as the "any Account" choice, not as an Account named ""', () => {
    const criteria = parseSearchQuery({ account: '', to: '2026-06-30' });

    expect(isOk(criteria)).toBe(true);
    if (!isOk(criteria)) return;
    expect(criteria.value.account).toBeUndefined();
    expect(criteria.value.to).toBe('2026-06-30');
  });

  it('refuses an Account given twice, which arrives as a list', () => {
    const criteria = parseSearchQuery({ account: [CASH, SALES] });

    expect(isErr(criteria) && criteria.error.code).toBe('INVALID_INPUT');
  });

  it('ignores a parameter that is no criterion of this search', () => {
    const criteria = parseSearchQuery({ from: '2026-06-01', page: '2' });

    expect(isOk(criteria) && criteria.value).toEqual({ from: '2026-06-01' });
  });

  it.each([
    ['a day in another order', { from: '01/06/2026' }],
    ['a day no calendar has', { to: '2026-02-30' }],
    ['an instant rather than a day', { from: '2026-06-01T00:00:00Z' }],
    ['a word', { to: 'june' }],
  ])('refuses %s rather than searching without it', (_case, query) => {
    const criteria = parseSearchQuery(query);

    expect(isErr(criteria)).toBe(true);
    if (!isErr(criteria)) return;
    expect(criteria.error.code).toBe('INVALID_INPUT');
    expect(criteria.error.message).toContain('search criteria');
  });

  it('refuses a criterion given twice, which arrives as a list', () => {
    const criteria = parseSearchQuery({ from: ['2026-06-01', '2026-07-01'] });

    expect(isErr(criteria) && criteria.error.code).toBe('INVALID_INPUT');
  });

  it('reads the memo term out of the query, beside the other criteria', () => {
    const criteria = parseSearchQuery({ from: '2026-06-01', account: CASH, memo: 'rent' });

    expect(isOk(criteria) && criteria.value).toEqual({
      from: '2026-06-01',
      account: CASH,
      memo: 'rent',
    });
  });

  it('reads an empty memo box as an absent criterion, not as a term of nothing', () => {
    const criteria = parseSearchQuery({ memo: '', to: '2026-06-30' });

    expect(isOk(criteria)).toBe(true);
    if (!isOk(criteria)) return;
    expect(criteria.value.memo).toBeUndefined();
    expect(criteria.value.to).toBe('2026-06-30');
  });

  it('carries a term of only whitespace through, for the domain to read as absent', () => {
    const criteria = parseSearchQuery({ memo: '  ' });

    expect(isOk(criteria) && criteria.value.memo).toBe('  ');
  });

  it('carries a wildcard in a term through unchanged, since it is a character to match', () => {
    const criteria = parseSearchQuery({ memo: '100%_off' });

    expect(isOk(criteria) && criteria.value.memo).toBe('100%_off');
  });

  it('reads the Title out of the query as title, beside the other criteria and unchanged', () => {
    const criteria = parseSearchQuery({ from: '2026-06-01', title: ' 100%_juice ', memo: 'june' });

    expect(isOk(criteria) && criteria.value).toEqual({
      from: '2026-06-01',
      title: ' 100%_juice ',
      memo: 'june',
    });
  });

  it('reads an empty Title box as an absent criterion, not as a Title of nothing', () => {
    const criteria = parseSearchQuery({ title: '', to: '2026-06-30' });

    expect(isOk(criteria) && criteria.value).toEqual({ to: '2026-06-30' });
  });

  it('refuses a Title given twice, which arrives as a list', () => {
    const criteria = parseSearchQuery({ title: ['Rent', 'Fuel'] });

    expect(isErr(criteria) && criteria.error.code).toBe('INVALID_INPUT');
  });

  it('refuses a memo term given twice, which arrives as a list', () => {
    const criteria = parseSearchQuery({ memo: ['rent', 'fuel'] });

    expect(isErr(criteria) && criteria.error.code).toBe('INVALID_INPUT');
  });
});

describe('offeredTitleSchema', () => {
  const offered = {
    title: 'Rent',
    lines: [
      { account: EXPENSES, side: 'debit', amount: 12500 },
      { account: CASH, side: 'credit', amount: 12500 },
    ],
    suggested: { debit: [EXPENSES], credit: [CASH, SALES] },
  };

  it('carries a Title, its lines and the Accounts it suggests per Side', () => {
    expect(offeredTitleSchema.parse(offered)).toEqual(offered);
  });

  it('rejects a Title without its Suggested accounts', () => {
    expect(offeredTitleSchema.safeParse({ title: 'Rent', lines: offered.lines }).success).toBe(false);
  });

  it('rejects a Suggested account that is not an Account id, on either Side', () => {
    expect(
      offeredTitleSchema.safeParse({ ...offered, suggested: { debit: ['cash'], credit: [] } }).success,
    ).toBe(false);
    expect(
      offeredTitleSchema.safeParse({ ...offered, suggested: { debit: [], credit: ['cash'] } }).success,
    ).toBe(false);
  });
});

describe('parseIncomeStatementQuery', () => {
  it('reads both ends of the period out of the query', () => {
    expect(parseIncomeStatementQuery({ from: '2026-06-01', to: '2026-06-30', other: 'x' })).toEqual({
      ok: true,
      value: { from: '2026-06-01', to: '2026-06-30' },
    });
  });

  it.each([
    ['no parameters', {}],
    ['no From', { to: '2026-06-30' }],
    ['no To', { from: '2026-06-01' }],
    ['an empty From', { from: '', to: '2026-06-30' }],
    ['a To that is no calendar day', { from: '2026-02-01', to: '2026-02-30' }],
    ['a From given twice', { from: ['2026-06-01', '2026-06-02'], to: '2026-06-30' }],
  ])('refuses a query with %s as malformed', (_case, query) => {
    const period = parseIncomeStatementQuery(query);

    expect(isErr(period) && period.error).toEqual({
      code: 'INVALID_INPUT',
      message: 'The statement period is malformed.',
    });
  });
});

describe('parseAssetsAndLiabilitiesQuery', () => {
  it('reads the report date out of the query', () => {
    expect(parseAssetsAndLiabilitiesQuery({ date: '2030-01-15', other: 'x' })).toEqual({
      ok: true,
      value: { date: '2030-01-15' },
    });
  });

  it.each([
    ['no date', {}],
    ['an empty date', { date: '' }],
    ['a date that is no calendar day', { date: '2026-02-30' }],
    ['a date written day first', { date: '30-06-2026' }],
    ['a date given twice', { date: ['2026-06-30', '2026-07-31'] }],
  ])('refuses a query with %s as malformed', (_case, query) => {
    const asked = parseAssetsAndLiabilitiesQuery(query);

    expect(isErr(asked) && asked.error).toEqual({
      code: 'INVALID_INPUT',
      message: 'The report date is malformed.',
    });
  });
});

describe('parseMonthRangeQuery', () => {
  it('reads the first and last month of the range out of the query', () => {
    expect(parseMonthRangeQuery({ from: '2026-06', to: '2027-01', other: 'x' })).toEqual({
      ok: true,
      value: { from: '2026-06', to: '2027-01' },
    });
  });

  it('leaves the order of the months to the domain', () => {
    expect(parseMonthRangeQuery({ from: '2026-07', to: '2026-06' })).toEqual({
      ok: true,
      value: { from: '2026-07', to: '2026-06' },
    });
  });

  it.each([
    ['no parameters', {}],
    ['no From', { to: '2026-06' }],
    ['no To', { from: '2026-06' }],
    ['an empty From', { from: '', to: '2026-06' }],
    ['an empty To', { from: '2026-06', to: '' }],
    ['a From that is no calendar month', { from: '2026-6', to: '2026-07' }],
    ['a To that is a calendar day', { from: '2026-06', to: '2026-06-30' }],
    ['a From given twice', { from: ['2026-06', '2026-07'], to: '2026-08' }],
    ['a To given twice', { from: '2026-06', to: ['2026-07', '2026-08'] }],
  ])('refuses a query with %s as malformed', (_case, query) => {
    const range = parseMonthRangeQuery(query);

    expect(isErr(range) && range.error).toEqual({
      code: 'INVALID_INPUT',
      message: 'The range of months is malformed.',
    });
  });
});

describe('incomeStatementTrendSchema', () => {
  const amounts = { revenue: 3000, expense: 1000, netIncome: 2000 };
  const june = { from: '2026-06', to: '2026-06', partial: false, ...amounts };
  const trend = { unit: 'month', total: amounts, periods: [june], recorded: true };

  it("keeps the unit, the range's total and each period with its months and three values", () => {
    expect(incomeStatementTrendSchema.parse(trend)).toStrictEqual(trend);
  });

  it.each([
    ['an unknown unit', { ...trend, unit: 'week' }],
    ['a total without its Net income', { ...trend, total: { revenue: 3000, expense: 1000 } }],
    ['a period that does not start on a calendar month', { ...trend, periods: [{ ...june, from: '2026-6' }] }],
    ['a period that does not say whether it is partial', { ...trend, periods: [{ ...june, partial: undefined }] }],
    ['no word on whether anything is recorded', { unit: 'month', total: amounts, periods: [] }],
  ])('rejects %s', (_case, value) => {
    expect(incomeStatementTrendSchema.safeParse(value).success).toBe(false);
  });
});

describe('toIncomeStatementTrend', () => {
  it("carries the unit, the range's total, each period in order with its months and three values, and whether anything is recorded, and nothing else", () => {
    const amounts = (revenue: number, expense: number) => ({
      revenue: revenue as Money,
      expense: expense as Money,
      netIncome: (revenue - expense) as Money,
    });
    const cut = { from: '2026-02', to: '2026-03', partial: true, ...amounts(3000, 1000) };
    const whole = { from: '2026-04', to: '2026-06', partial: false, ...amounts(0, 500) };
    const trend = {
      unit: 'quarter' as const,
      total: { ...amounts(3000, 1500), extra: 'dropped' },
      periods: [{ ...cut, extra: 'dropped' }, whole],
      recorded: true,
      extra: 'dropped',
    };

    expect(toIncomeStatementTrend(trend)).toStrictEqual({
      unit: 'quarter',
      total: amounts(3000, 1500),
      periods: [cut, whole],
      recorded: true,
    });
  });
});

describe('parseTrendUnitQuery', () => {
  it('reads an absent unit as month', () => {
    expect(parseTrendUnitQuery({})).toEqual({ ok: true, value: 'month' });
  });

  it.each(['month', 'quarter', 'year'])('reads %s', (unit) => {
    expect(parseTrendUnitQuery({ unit })).toEqual({ ok: true, value: unit });
  });

  it.each([
    ['empty', ''],
    ['unknown', 'week'],
    ['capitalised', 'Month'],
    ['repeated', ['month', 'month']],
  ])('refuses a unit that is %s as invalid input', (_case, unit) => {
    const parsed = parseTrendUnitQuery({ unit });

    expect(isErr(parsed) && parsed.error).toEqual({
      code: 'INVALID_INPUT',
      message: 'The unit of the trend is unknown.',
    });
  });
});

describe('incomeStatementTrendQuerySchema', () => {
  const asked = { from: '2026-06', to: '2026-07', unit: 'quarter' };

  it('keeps the range and the unit', () => {
    expect(incomeStatementTrendQuerySchema.parse(asked)).toStrictEqual(asked);
  });

  it('refuses a range with no unit', () => {
    expect(incomeStatementTrendQuerySchema.safeParse({ from: '2026-06', to: '2026-07' }).success).toBe(false);
  });
});

describe('toAssetsAndLiabilitiesTrend', () => {
  it('carries each month in order with its three values, and whether anything is recorded, and nothing else', () => {
    const june = {
      month: '2026-06',
      totalAssets: 9000 as Money,
      totalLiabilities: 12000 as Money,
      netWorth: -3000 as Money,
      extra: 'dropped',
    };
    const july = { month: '2026-07', totalAssets: 0 as Money, totalLiabilities: 0 as Money, netWorth: 0 as Money };

    const trend = toAssetsAndLiabilitiesTrend({ months: [june, july], recorded: true });

    expect(trend).toEqual({
      months: [
        { month: '2026-06', totalAssets: 9000, totalLiabilities: 12000, netWorth: -3000 },
        { month: '2026-07', totalAssets: 0, totalLiabilities: 0, netWorth: 0 },
      ],
      recorded: true,
    });
    expect(assetsAndLiabilitiesTrendSchema.parse(trend)).toEqual(trend);
  });

  it('carries books with nothing recorded', () => {
    expect(toAssetsAndLiabilitiesTrend({ months: [], recorded: false })).toEqual({ months: [], recorded: false });
  });
});

describe('accountTrendSchema', () => {
  const figures = { days: [{ day: '2026-06-10', amount: -5 }], change: -5 };
  const amount = { ...figures, figure: 'amount', accountType: 'revenue' };
  const change = { ...figures, figure: 'change', accountType: 'asset' };
  const balance = { ...figures, figure: 'balance', accountType: 'liability', balance: 40 };

  it.each([
    ["a revenue Account's daily amounts", amount],
    ["an expense Account's daily amounts", { ...amount, accountType: 'expense' }],
    ["a narrowed asset Account's daily changes", change],
    ["a liability Account's daily balances and last balance", balance],
    ["an equity Account's daily balances", { ...balance, accountType: 'equity' }],
  ])('carries %s', (_case, trend) => {
    expect(accountTrendSchema.parse(trend)).toEqual(trend);
  });

  it.each([
    ['balance', 'asset'],
    ['change', 'equity'],
    ['amount', 'expense'],
  ])('carries the kind of a daily %s too large to draw', (figure, accountType) => {
    const trend = { figure, accountType, undrawn: 'sumTooLarge' };

    expect(accountTrendSchema.parse(trend)).toEqual(trend);
  });

  it('carries the kind of a trend over too long a range', () => {
    const trend = { figure: 'balance', accountType: 'asset', undrawn: 'rangeTooLong' };

    expect(accountTrendSchema.parse(trend)).toEqual(trend);
  });

  it('carries no trend', () => {
    expect(accountTrendSchema.parse(null)).toBeNull();
  });

  it.each([
    ['an amount of an asset Account', { ...amount, accountType: 'asset' }],
    ['a change of an expense Account', { ...change, accountType: 'expense' }],
    ['a balance of a revenue Account', { ...balance, accountType: 'revenue' }],
    ['an undrawn balance of a revenue Account', { figure: 'balance', accountType: 'revenue', undrawn: 'sumTooLarge' }],
    ['a balance with no last balance', { ...figures, figure: 'balance', accountType: 'asset' }],
  ])('refuses %s', (_case, trend) => {
    expect(accountTrendSchema.safeParse(trend).success).toBe(false);
  });
});

describe('toAssetsAndLiabilities', () => {
  it('carries each section with its rows and total, and Net worth', () => {
    const banks = '01920000-0000-7000-8000-00000000f001' as AccountGroupId;
    const cash = { kind: 'account', account: CASH, name: 'Cash', total: 9000 as Money } as const;
    const checking = { ...cash, account: SALES, name: 'Checking', total: -2000 as Money };
    const payable = { ...cash, name: 'Accounts payable', total: 400 as Money };

    const report = toAssetsAndLiabilities({
      assets: {
        total: 7000 as Money,
        rows: [cash, { kind: 'group', group: banks, name: 'Banks', total: -2000 as Money, collapsed: true, accounts: [checking] }],
      },
      liabilities: { total: 400 as Money, rows: [payable] },
      netWorth: 6600 as Money,
    });

    expect(report).toEqual({
      assets: {
        total: 7000,
        rows: [
          { kind: 'account', account: CASH, name: 'Cash', total: 9000 },
          {
            kind: 'group',
            group: banks,
            name: 'Banks',
            total: -2000,
            collapsed: true,
            accounts: [{ kind: 'account', account: SALES, name: 'Checking', total: -2000 }],
          },
        ],
      },
      liabilities: { total: 400, rows: [{ kind: 'account', account: CASH, name: 'Accounts payable', total: 400 }] },
      netWorth: 6600,
    });
    expect(assetsAndLiabilitiesSchema.parse(report)).toEqual(report);
  });
});

describe('toIncomeStatement', () => {
  it('carries each section, its Accounts in order with their totals, and the net income', () => {
    const sales = {
      kind: 'account',
      account: CASH,
      name: 'Sales',
      total: 9500 as Money,
      fixed: false,
    } as const;
    const travel = { ...sales, name: 'Travel', total: -5000 as Money };
    const rent = { ...sales, name: 'Rent', total: 3000 as Money, fixed: true };

    expect(
      toIncomeStatement({
        revenue: { total: 9500 as Money, fixed: 0 as Money, variable: 9500 as Money, rows: [sales] },
        expense: { total: -2000 as Money, fixed: 3000 as Money, variable: -5000 as Money, rows: [rent, travel] },
        netIncome: 11500 as Money,
      }),
    ).toEqual({
      revenue: {
        total: 9500,
        fixed: 0,
        variable: 9500,
        rows: [{ kind: 'account', account: CASH, name: 'Sales', total: 9500, fixed: false }],
      },
      expense: {
        total: -2000,
        fixed: 3000,
        variable: -5000,
        rows: [
          { kind: 'account', account: CASH, name: 'Rent', total: 3000, fixed: true },
          { kind: 'account', account: CASH, name: 'Travel', total: -5000, fixed: false },
        ],
      },
      netIncome: 11500,
    });
  });
  it('carries an Account group with its subtotal, whether it is collapsed and its Accounts in order', () => {
    const food = '01920000-0000-7000-8000-00000000f001' as AccountGroupId;
    const groceries = { kind: 'account', account: CASH, name: 'Groceries', total: 2000 as Money, fixed: true } as const;
    const dining = { ...groceries, account: SALES, name: 'Dining', total: 3000 as Money, fixed: false };

    expect(
      toIncomeStatement({
        revenue: { total: 0 as Money, fixed: 0 as Money, variable: 0 as Money, rows: [] },
        expense: {
          total: 5000 as Money,
          fixed: 2000 as Money,
          variable: 3000 as Money,
          rows: [
            { kind: 'group', group: food, name: 'Food', total: 5000 as Money, collapsed: false, accounts: [groceries, dining] },
          ],
        },
        netIncome: -5000 as Money,
      }).expense,
    ).toEqual({
      total: 5000,
      fixed: 2000,
      variable: 3000,
      rows: [
        {
          kind: 'group',
          group: food,
          name: 'Food',
          total: 5000,
          collapsed: false,
          accounts: [
            { kind: 'account', account: CASH, name: 'Groceries', total: 2000, fixed: true },
            { kind: 'account', account: SALES, name: 'Dining', total: 3000, fixed: false },
          ],
        },
      ],
    });
  });
});

describe('incomeStatementSchema', () => {
  const statement = (row: unknown) => ({
    revenue: { total: 0, fixed: 0, variable: 0, rows: [] },
    expense: { total: 0, fixed: 0, variable: 0, rows: [row] },
    netIncome: 0,
  });

  it('accepts a group row holding Accounts, collapsed or not', () => {
    const group = {
      kind: 'group',
      group: '01920000-0000-7000-8000-00000000f001',
      name: 'Food',
      total: 2000,
      collapsed: true,
      accounts: [{ kind: 'account', account: CASH, name: 'Groceries', total: 2000, fixed: true }],
    };

    expect(incomeStatementSchema.parse(statement(group)).expense.rows).toEqual([group]);
    expect(incomeStatementSchema.parse(statement({ ...group, collapsed: false })).expense.rows).toEqual([
      { ...group, collapsed: false },
    ]);
  });

  it.each([
    ['a group whose id is not a uuid', { kind: 'group', group: 'food', name: 'Food', total: 0, collapsed: false, accounts: [] }],
    ['a group not saying whether it is collapsed', {
      kind: 'group',
      group: '01920000-0000-7000-8000-00000000f001',
      name: 'Food',
      total: 0,
      accounts: [],
    }],
    ['a group holding a group', {
      kind: 'group',
      group: '01920000-0000-7000-8000-00000000f001',
      name: 'Food',
      total: 0,
      collapsed: false,
      accounts: [
        { kind: 'group', group: '01920000-0000-7000-8000-00000000f002', name: 'Inner', total: 0, collapsed: false, accounts: [] },
      ],
    }],
    ['a row of another kind', { kind: 'title', account: CASH, name: 'Rent', total: 0, fixed: false }],
    ['an Account not saying whether it is fixed', { kind: 'account', account: CASH, name: 'Rent', total: 0 }],
  ])('refuses %s', (_case, row) => {
    expect(incomeStatementSchema.safeParse(statement(row)).success).toBe(false);
  });
});

describe('toLoggedEntry', () => {
  const entry = {
    id: ENTRY_ID,
    entryDate: '2026-09-15',
    title: '',
    memo: '',
    lines: [],
    total: 0 as Money,
    createdAt: CREATED_AT,
    enteredAt: new Date('2026-09-14T00:00:00.000Z'),
  };

  it('carries the instant it was entered beside the posted fields', () => {
    const logged = toLoggedEntry(entry);

    expect(logged.enteredAt).toBe('2026-09-14T00:00:00.000Z');
    expect(logged.createdAt).toBe('2026-09-15T00:30:00.000Z');
    expect(loggedEntrySchema.safeParse(logged).success).toBe(true);
  });

  it('is a contract that refuses an Entry without the instant it was entered', () => {
    const { enteredAt: _enteredAt, ...withoutIt } = toLoggedEntry(entry);

    expect(loggedEntrySchema.safeParse(withoutIt).success).toBe(false);
  });
});

describe('entryLogInputSchema', () => {
  it('accepts no input, an empty one, and a cursor', () => {
    const after = { enteredAt: '2026-09-14T00:00:00.000Z', id: ENTRY_ID };

    expect(entryLogInputSchema.safeParse(undefined).success).toBe(true);
    expect(entryLogInputSchema.safeParse({}).success).toBe(true);
    expect(entryLogInputSchema.parse({ after })).toEqual({ after, shown: 0 });
  });

  it('carries the shown count and refuses one that is negative or not whole', () => {
    const after = { enteredAt: '2026-09-14T00:00:00.000Z', id: ENTRY_ID };

    expect(entryLogInputSchema.parse({ after, shown: 450 })).toEqual({ after, shown: 450 });
    expect(entryLogInputSchema.safeParse({ after, shown: -1 }).success).toBe(false);
    expect(entryLogInputSchema.safeParse({ after, shown: 1.5 }).success).toBe(false);
  });

  it('accepts a cursor to reread through and refuses one with no cursor', () => {
    const through = { enteredAt: '2026-09-14T00:00:00.000Z', id: ENTRY_ID };

    expect(entryLogInputSchema.parse({ through })).toEqual({ through });
    expect(entryLogInputSchema.safeParse({ through: { id: ENTRY_ID } }).success).toBe(false);
  });

  it('refuses a cursor missing its instant or with an id that is not an Entry id', () => {
    expect(entryLogInputSchema.safeParse({ after: { id: ENTRY_ID } }).success).toBe(false);
    expect(
      entryLogInputSchema.safeParse({ after: { enteredAt: '2026-09-14T00:00:00.000Z', id: 'x' } }).success,
    ).toBe(false);
  });
});

describe('entryLogSchema', () => {
  it.each(['more', 'end', 'limit'])('accepts the end %s', (end) => {
    expect(entryLogSchema.safeParse({ entries: [], end }).success).toBe(true);
  });

  it('refuses an end that is not more, end or limit, and a log missing its entries or its end', () => {
    expect(entryLogSchema.safeParse({ entries: [], end: 'over' }).success).toBe(false);
    expect(entryLogSchema.safeParse({ entries: [] }).success).toBe(false);
    expect(entryLogSchema.safeParse({ end: 'end' }).success).toBe(false);
  });
});

describe('searchPageInputSchema', () => {
  const cursor = { entryDate: '2026-09-14', enteredAt: '2026-09-14T00:00:00.000Z', id: ENTRY_ID };

  it('accepts the Search criteria alone, with a cursor to continue after, or with one to reread through', () => {
    expect(searchPageInputSchema.parse({ memo: 'rent' })).toEqual({ memo: 'rent' });
    expect(searchPageInputSchema.parse({ window: { after: cursor } })).toEqual({
      window: { after: cursor, shown: 0 },
    });
    expect(searchPageInputSchema.parse({ from: '2026-09-01', window: { through: cursor } })).toEqual({
      from: '2026-09-01',
      window: { through: cursor },
    });
  });

  it('carries the shown count and refuses one that is negative or not whole', () => {
    expect(searchPageInputSchema.parse({ window: { after: cursor, shown: 450 } }).window).toEqual({
      after: cursor,
      shown: 450,
    });
    expect(searchPageInputSchema.safeParse({ window: { after: cursor, shown: -1 } }).success).toBe(false);
    expect(searchPageInputSchema.safeParse({ window: { after: cursor, shown: 1.5 } }).success).toBe(false);
  });

  it('refuses a window that is both, or that has neither a known cursor key nor a whole cursor', () => {
    expect(searchPageInputSchema.safeParse({ window: { after: cursor, through: cursor } }).success).toBe(
      false,
    );
    expect(searchPageInputSchema.safeParse({ window: { since: cursor } }).success).toBe(false);
    expect(searchPageInputSchema.safeParse({ window: { through: { id: ENTRY_ID } } }).success).toBe(false);
  });
});

describe('searchCursorSchema', () => {
  const cursor = { entryDate: '2026-09-14', enteredAt: '2026-09-14T00:00:00.000Z', id: ENTRY_ID };

  it('accepts a calendar day, an instant and an Entry id', () => {
    expect(searchCursorSchema.parse(cursor)).toEqual(cursor);
  });

  it.each([
    ['a day that is not a calendar day', { ...cursor, entryDate: '2026-02-30' }],
    ['an instant that is not one', { ...cursor, enteredAt: 'yesterday' }],
    ['an id that is not an Entry id', { ...cursor, id: 'x' }],
    ['no day', { enteredAt: cursor.enteredAt, id: cursor.id }],
  ])('refuses %s', (_name, input) => {
    expect(searchCursorSchema.safeParse(input).success).toBe(false);
  });
});

describe('searchPageSchema', () => {
  it.each(['more', 'end', 'limit'])('accepts the end %s', (end) => {
    expect(searchPageSchema.safeParse({ entries: [], end }).success).toBe(true);
  });

  it('refuses an end that is not more, end or limit, and a page missing its entries or its end', () => {
    expect(searchPageSchema.safeParse({ entries: [], end: 'over' }).success).toBe(false);
    expect(searchPageSchema.safeParse({ entries: [] }).success).toBe(false);
    expect(searchPageSchema.safeParse({ end: 'end' }).success).toBe(false);
  });
});
