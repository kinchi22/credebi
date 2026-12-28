import { describe, expect, it } from 'vitest';
import {
  addEntryTemplateInputSchema,
  deleteEntryTemplateInputSchema,
  editEntryTemplateInputSchema,
  entryTemplateIdSchema,
  entryTemplateSchema,
  entryTemplatesSchema,
  moveEntryTemplateInputSchema,
  movedInTemplates,
  placedInTemplates,
  parseEntryTemplateForm,
  toEntryTemplate,
  toListedEntryTemplate,
} from './entry-templates';
import { type AccountId } from './accounts';
import { domainError } from './errors';
import { err, isErr, isOk } from './result';
import { type EntryTemplateId } from './entry-templates';
import { type SubmittedFields } from './entries';
import { type Money } from './money';

type Submitted = Readonly<Record<string, string | readonly string[]>>;

const valuesOf = (fields: Submitted, name: string): readonly string[] => {
  const value = fields[name];
  if (value === undefined) return [];
  return typeof value === 'string' ? [value] : value;
};

const submitted = (fields: Submitted): SubmittedFields => ({
  get: (name) => valuesOf(fields, name)[0],
  getAll: (name) => valuesOf(fields, name),
});

const FOOD = '01920000-0000-7000-8000-000000000001';
const CASH = '01920000-0000-7000-8000-000000000002';

const TWO_LINE = {
  entryFormMode: 'two-line',
  title: 'Lunch',
  memo: 'with colleagues',
  debitAccount: FOOD,
  creditAccount: CASH,
  amount: '1000',
};

describe('parseEntryTemplateForm', () => {
  it('reads a Two-line mode form into a debit and a credit line with the same amount', () => {
    const result = parseEntryTemplateForm(submitted(TWO_LINE));

    expect(isOk(result) && result.value).toEqual({
      title: 'Lunch',
      memo: 'with colleagues',
      lines: [
        { account: FOOD, side: 'debit', amount: 1000 },
        { account: CASH, side: 'credit', amount: 1000 },
      ],
      repeat: null,
    });
  });

  it('keeps a blank amount as none rather than refusing the form', () => {
    const result = parseEntryTemplateForm(submitted({ ...TWO_LINE, amount: '' }));

    expect(isOk(result) && result.value.lines.map((line) => line.amount)).toEqual([null, null]);
  });

  it('refuses an amount that is not digits with a reason that names the amount', () => {
    for (const amount of ['12.5', '1,000', 'abc', '-5']) {
      const result = parseEntryTemplateForm(submitted({ ...TWO_LINE, amount }));

      expect(result).toEqual(
        err(
          domainError(
            'INVALID_AMOUNT',
            'An amount, when given, must be a whole number of digits greater than zero.',
          ),
        ),
      );
    }
  });

  it('refuses a Two-line mode form that names no credit Account', () => {
    const { creditAccount: _creditAccount, ...without } = TWO_LINE;

    expect(isErr(parseEntryTemplateForm(submitted(without)))).toBe(true);
  });

  it('reads a Multi-line mode form line by line, a blank amount being none', () => {
    const result = parseEntryTemplateForm(
      submitted({
        entryFormMode: 'multi-line',
        title: 'Pay',
        memo: '',
        account: [FOOD, CASH],
        side: ['debit', 'credit'],
        amount: ['', '500'],
      }),
    );

    expect(isOk(result) && result.value.lines).toEqual([
      { account: FOOD, side: 'debit', amount: null },
      { account: CASH, side: 'credit', amount: 500 },
    ]);
  });

  it('refuses a malformed form with a reason that says so', () => {
    expect(parseEntryTemplateForm(submitted({ ...TWO_LINE, title: undefined as unknown as string }))).toEqual(
      err(domainError('INVALID_INPUT', 'The frequent entry form is incomplete or malformed.')),
    );
  });

  it('refuses a Multi-line mode form whose lines are not all given in full', () => {
    const result = parseEntryTemplateForm(
      submitted({
        entryFormMode: 'multi-line',
        title: 'Pay',
        memo: '',
        account: [FOOD, CASH],
        side: ['debit', 'credit'],
        amount: ['500'],
      }),
    );

    expect(isErr(result)).toBe(true);
  });

  it('refuses a form with no known Entry form mode', () => {
    expect(isErr(parseEntryTemplateForm(submitted({ ...TWO_LINE, entryFormMode: 'three-line' })))).toBe(true);
  });
});

describe('parseEntryTemplateForm on the repeat', () => {
  const rule = { repeatEvery: 'month', repeatFirstDay: '2026-11-30', repeatWeekend: 'before' };
  const repeatOf = (fields: Record<string, string>) => {
    const result = parseEntryTemplateForm(submitted({ ...TWO_LINE, ...fields }));
    return isOk(result) ? result.value.repeat : result.error.code;
  };

  it('reads a whole rule, the month end chosen or not', () => {
    expect(repeatOf({ ...rule, repeatMonthEnd: 'true' })).toEqual({
      every: 'month',
      firstDay: '2026-11-30',
      monthEnd: true,
      weekend: 'before',
    });
    expect(repeatOf(rule)).toMatchObject({ monthEnd: false });
    expect(repeatOf({ ...rule, repeatMonthEnd: 'false' })).toMatchObject({ monthEnd: false });
  });

  it.each([
    ['month', 'stay'],
    ['month', 'after'],
    ['year', 'before'],
  ])('takes a repeat every %s with the weekend choice %s', (every, weekend) => {
    expect(repeatOf({ ...rule, repeatEvery: every, repeatWeekend: weekend })).toMatchObject({ every, weekend });
  });

  it('reads no rule from a form that answers a field it lacks with null', () => {
    const fields = submitted(TWO_LINE);
    const result = parseEntryTemplateForm({ ...fields, get: (name) => fields.get(name) ?? null });

    expect(isOk(result) && result.value.repeat).toBeNull();
  });

  it('says that the repeat is what was refused', () => {
    expect(parseEntryTemplateForm(submitted({ ...TWO_LINE, ...rule, repeatEvery: 'week' }))).toEqual(
      err(domainError('INVALID_INPUT', 'The repeat of the frequent entry is incomplete or malformed.')),
    );
  });

  it('reads no rule when it does not repeat, whatever else is sent', () => {
    expect(repeatOf({ ...rule, repeatEvery: 'none' })).toBeNull();
    expect(repeatOf({})).toBeNull();
  });

  it.each([
    ['an unknown repeat', { ...rule, repeatEvery: 'week' }],
    ['no first day', { repeatEvery: 'month', repeatWeekend: 'stay' }],
    ['a blank first day', { ...rule, repeatFirstDay: '' }],
    ['a day no month has', { ...rule, repeatFirstDay: '2026-11-31' }],
    ['no weekend choice', { repeatEvery: 'year', repeatFirstDay: '2026-11-30' }],
  ])('refuses %s', (_name, fields) => {
    expect(repeatOf(fields)).toBe('INVALID_INPUT');
  });
});

describe('toEntryTemplate', () => {
  it('carries a line whose Account was removed as none, and an amount left blank as none', () => {
    const id = entryTemplateIdSchema.parse('01920000-0000-7000-8000-0000000000a1');
    const template = toEntryTemplate({
      id,
      title: 'Lunch',
      memo: '',
      lines: [
        { account: FOOD as AccountId, side: 'debit', amount: 1000 as Money },
        { account: null, side: 'credit', amount: null },
      ],
      repeat: null,
    });

    expect(entryTemplateSchema.parse(template)).toEqual(template);
    expect(template.lines[1]).toEqual({ account: null, side: 'credit', amount: null });
  });
});

describe('toListedEntryTemplate', () => {
  const listed = {
    id: entryTemplateIdSchema.parse('01920000-0000-7000-8000-0000000000a1'),
    title: 'Rent',
    memo: '',
    lines: [{ account: null, side: 'debit', amount: null }],
    repeat: null,
  } as const;

  it.each(['2026-11-05', null])('carries the day of the latest Entry, %s, through the list\'s schema', (latestEntryDay) => {
    const template = toListedEntryTemplate({ ...listed, latestEntryDay });

    expect(entryTemplatesSchema.parse([template])).toEqual([{ ...listed, latestEntryDay }]);
  });

  it('is refused by the list\'s schema with a day that is not one', () => {
    expect(entryTemplatesSchema.safeParse([{ ...listed, latestEntryDay: '2026-02-30' }]).success).toBe(false);
  });
});

describe('addEntryTemplateInputSchema', () => {
  it('refuses a line whose Side is neither debit nor credit, and a line with no Account', () => {
    const line = { account: FOOD, side: 'debit', amount: null };

    expect(
      addEntryTemplateInputSchema.safeParse({ title: 'Lunch', memo: '', lines: [{ ...line, side: 'sideways' }] })
        .success,
    ).toBe(false);
    expect(
      addEntryTemplateInputSchema.safeParse({ title: 'Lunch', memo: '', lines: [{ side: 'debit', amount: null }] })
        .success,
    ).toBe(false);
  });

  it('refuses an input with no Title or no memo', () => {
    expect(addEntryTemplateInputSchema.safeParse({ memo: '', lines: [] }).success).toBe(false);
    expect(addEntryTemplateInputSchema.safeParse({ title: 'Lunch', lines: [] }).success).toBe(false);
  });

  it('accepts a line with no amount', () => {
    const parsed = addEntryTemplateInputSchema.safeParse({
      title: 'Lunch',
      memo: '',
      lines: [{ account: FOOD, side: 'debit', amount: null }],
      repeat: null,
    });

    expect(parsed.success).toBe(true);
  });
});

describe('editEntryTemplateInputSchema and deleteEntryTemplateInputSchema', () => {
  const id = '01920000-0000-7000-8000-0000000000a1';
  const lines = [{ account: FOOD, side: 'debit', amount: null }];

  it('needs the id of the template beside what the add input holds', () => {
    expect(editEntryTemplateInputSchema.safeParse({ id, title: 'Lunch', memo: '', lines, repeat: null }).success).toBe(true);
    expect(editEntryTemplateInputSchema.safeParse({ title: 'Lunch', memo: '', lines }).success).toBe(false);
    expect(editEntryTemplateInputSchema.safeParse({ id: 'nope', title: 'Lunch', memo: '', lines }).success).toBe(false);
  });

  it('needs only a well-formed id to delete', () => {
    expect(deleteEntryTemplateInputSchema.safeParse({ id }).success).toBe(true);
    expect(deleteEntryTemplateInputSchema.safeParse({ id: 'nope' }).success).toBe(false);
    expect(deleteEntryTemplateInputSchema.safeParse({}).success).toBe(false);
  });
});

describe('movedInTemplates', () => {
  const template = (n: number): { readonly id: EntryTemplateId } => ({
    id: entryTemplateIdSchema.parse(`01920000-0000-7000-8000-00000000000${String(n)}`),
  });
  const [A, B, C, D] = [template(1), template(2), template(3), template(4)] as const;
  const list = [A, B, C, D];
  const ids = (templates: readonly { id: string }[]): string[] => templates.map(({ id }) => id);

  it('puts a template before another one further up', () => {
    expect(ids(movedInTemplates(list, { id: D.id, before: B.id }))).toEqual(ids([A, D, B, C]));
  });

  it('puts a template before another one further down', () => {
    expect(ids(movedInTemplates(list, { id: A.id, before: D.id }))).toEqual(ids([B, C, A, D]));
  });

  it('puts a template last when it goes before nothing', () => {
    expect(ids(movedInTemplates(list, { id: A.id, before: null }))).toEqual(ids([B, C, D, A]));
  });

  it('puts a template first when it goes before the first one', () => {
    expect(ids(movedInTemplates(list, { id: C.id, before: A.id }))).toEqual(ids([C, A, B, D]));
  });

  it('leaves the order alone when a template goes before itself', () => {
    expect(ids(movedInTemplates(list, { id: B.id, before: B.id }))).toEqual(ids(list));
  });

  it('leaves the order alone when the template is not in the list', () => {
    const gone = entryTemplateIdSchema.parse('01920000-0000-7000-8000-0000000000ff');
    expect(ids(movedInTemplates(list, { id: gone, before: A.id }))).toEqual(ids(list));
  });

  it('leaves the order alone when the template to go before is not in the list', () => {
    const gone = entryTemplateIdSchema.parse('01920000-0000-7000-8000-0000000000ff');
    expect(ids(movedInTemplates(list, { id: A.id, before: gone }))).toEqual(ids(list));
  });

  it('does not change the list it is given', () => {
    movedInTemplates(list, { id: D.id, before: A.id });
    expect(ids(list)).toEqual(ids([A, B, C, D]));
  });
});

describe('moveEntryTemplateInputSchema', () => {
  const id = '01920000-0000-7000-8000-000000000001';

  it('accepts a template and the one it goes before, or none', () => {
    expect(moveEntryTemplateInputSchema.safeParse({ id, before: id }).success).toBe(true);
    expect(moveEntryTemplateInputSchema.safeParse({ id, before: null }).success).toBe(true);
  });

  it('refuses an id that is not a template id', () => {
    expect(moveEntryTemplateInputSchema.safeParse({ id: 'x', before: null }).success).toBe(false);
    expect(moveEntryTemplateInputSchema.safeParse({ id, before: 'x' }).success).toBe(false);
    expect(moveEntryTemplateInputSchema.safeParse({ id }).success).toBe(false);
  });
});

describe('placedInTemplates', () => {
  const [A, B, C] = [1, 2, 3].map((n) => ({
    id: entryTemplateIdSchema.parse(`01920000-0000-7000-8000-00000000000${String(n)}`),
  })) as [{ id: EntryTemplateId }, { id: EntryTemplateId }, { id: EntryTemplateId }];
  const gone = entryTemplateIdSchema.parse('01920000-0000-7000-8000-0000000000ff');

  it('answers the new order of a move that can be made', () => {
    expect(placedInTemplates([A, B, C], { id: C.id, before: A.id })).toEqual([C, A, B]);
  });

  it('answers the same order for a template put before itself', () => {
    expect(placedInTemplates([A, B, C], { id: B.id, before: B.id })).toEqual([A, B, C]);
  });

  it('answers nothing when the template or the one it goes before is not in the list', () => {
    expect(placedInTemplates([A, B, C], { id: gone, before: A.id })).toBeUndefined();
    expect(placedInTemplates([A, B, C], { id: A.id, before: gone })).toBeUndefined();
  });
});
