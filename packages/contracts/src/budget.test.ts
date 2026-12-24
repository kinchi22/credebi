import { describe, expect, it } from 'vitest';
import { parseBudgetQuery, saveBudgetInputSchema } from './budget';

const ACCOUNT = '01920000-0000-7000-8000-00000000c001';

describe('parseBudgetQuery', () => {
  it('takes the month of the query and leaves the rest', () => {
    expect(parseBudgetQuery({ month: '2026-06', other: 'x' })).toEqual({ ok: true, value: { month: '2026-06' } });
  });

  it.each([
    ['no month', {}],
    ['an empty month', { month: '' }],
    ['a month that does not exist', { month: '2026-13' }],
    ['a day', { month: '2026-06-01' }],
    ['two months', { month: ['2026-06', '2026-07'] }],
  ])('refuses a query with %s', (_case, query) => {
    expect(parseBudgetQuery(query)).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } });
  });
});

describe('saveBudgetInputSchema', () => {
  it('takes a month and a whole amount for each Account', () => {
    const input = { month: '2026-06', amounts: [{ account: ACCOUNT, amount: 100 }] };

    expect(saveBudgetInputSchema.parse(input)).toEqual(input);
  });

  it.each([
    ['a fraction', { month: '2026-06', amounts: [{ account: ACCOUNT, amount: 1.5 }] }],
    ['text', { month: '2026-06', amounts: [{ account: ACCOUNT, amount: '1' }] }],
    ['no Account id', { month: '2026-06', amounts: [{ account: 'Food', amount: 1 }] }],
    ['no month', { amounts: [] }],
  ])('refuses %s', (_case, input) => {
    expect(saveBudgetInputSchema.safeParse(input).success).toBe(false);
  });
});
