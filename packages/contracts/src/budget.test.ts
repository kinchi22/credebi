import { describe, expect, it } from 'vitest';
import { type AccountGroupId, type AccountId } from './accounts';
import {
  parseBudgetQuery,
  saveBudgetInputSchema,
  setBudgetsInputSchema,
  toBudgetPlan,
  toBudgetReport,
} from './budget';
import { domainError } from './errors';
import { type Money } from './money';
import { err } from './result';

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
    expect(parseBudgetQuery(query)).toEqual(err(domainError('INVALID_INPUT', 'The month is malformed.')));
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

const account = ACCOUNT as AccountId;
const group = '01920000-0000-7000-8000-00000000a001' as AccountGroupId;
const money = (amount: number): Money => amount as Money;

describe('toBudgetReport', () => {
  const figures = { budget: money(100), actual: money(-20) };
  const row = { kind: 'account' as const, account, name: 'Food', fixed: true, ...figures };
  const parts = { fixed: figures, variable: { budget: money(0), actual: money(3) } };

  it('carries every figure of each section, group and Account, and nothing more', () => {
    const grouped = { kind: 'group' as const, group, name: 'Living', collapsed: true, ...figures, accounts: [row] };
    const report = {
      revenue: { ...figures, ...parts, rows: [row] },
      expense: { ...figures, ...parts, rows: [grouped] },
      netIncome: figures,
      unbudgetedMonths: ['2026-05', '2026-07'],
    };

    expect(toBudgetReport({ ...report, netIncome: { ...figures, extra: 1 } as typeof figures })).toEqual(report);
  });
});

describe('toBudgetPlan', () => {
  const row = {
    kind: 'account' as const,
    account,
    name: 'Food',
    fixed: true,
    budget: money(5),
    lastBudget: money(7),
    lastActual: money(-2),
  };
  const grouped = { kind: 'group' as const, group, name: 'Living', accounts: [row] };

  it.each([
    ['a month with a last month', true],
    ['the first month of the calendar', false],
  ])('carries each Account figure, under its group, for %s', (_case, hasLastMonth) => {
    const plan = { revenue: [row], expense: [grouped], hasLastMonth };

    expect(toBudgetPlan(plan)).toEqual(plan);
  });
});

describe('setBudgetsInputSchema', () => {
  it('takes a month and at least one amount', () => {
    const input = { month: '2026-06', amounts: [{ account: ACCOUNT, amount: 0 }] };

    expect(setBudgetsInputSchema.parse(input)).toEqual(input);
    expect(setBudgetsInputSchema.safeParse({ ...input, amounts: [] }).success).toBe(false);
    expect(setBudgetsInputSchema.safeParse({ month: '2026-06' }).success).toBe(false);
  });
});
