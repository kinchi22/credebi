import { budgetPlanSchema, budgetReportSchema, domainError, type SaveBudgetRequest } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import {
  answerBudget,
  answerBudgetPlan,
  answerDefaultMonth,
  keepBudget,
  monthOfQuery,
  type ShowBudgetReport,
} from './budget';
import { toTrpcError } from './domain-error';

const ACCOUNT = '01920000-0000-7000-8000-00000000c001';
const SECTION = { budget: 0, actual: 0, rows: [] };
const REPORT = budgetReportSchema.parse({ revenue: SECTION, expense: SECTION, netIncome: { budget: 0, actual: 0 } });
const PLAN = budgetPlanSchema.parse({ revenue: [], expense: [], hasLastMonth: false });

const failing = (code: Parameters<typeof domainError>[0]) => () => Promise.reject(toTrpcError(domainError(code, 'No.')));

describe('answerBudget', () => {
  it('answers with the report of the month the query holds, asking for that month', async () => {
    const asked: string[] = [];
    const show: ShowBudgetReport = ({ month }) => {
      asked.push(month);
      return Promise.resolve(REPORT);
    };

    expect(await answerBudget(show, { month: '2026-06' })).toEqual({
      outcome: 'answered',
      month: '2026-06',
      shown: REPORT,
    });
    expect(asked).toEqual(['2026-06']);
  });

  it('refuses a month that is not one, asking for nothing', async () => {
    const asked: string[] = [];

    const answer = await answerBudget(({ month }) => {
      asked.push(month);
      return Promise.resolve(REPORT);
    }, { month: '2026-13' });

    expect(answer).toEqual({ outcome: 'refused' });
    expect(asked).toEqual([]);
  });

  it.each([
    ['INVALID_INPUT', 'refused'],
    ['DEPENDENCY_UNAVAILABLE', 'unavailable'],
  ] as const)('says a report that fails with %s is %s', async (code, outcome) => {
    expect(await answerBudget(failing(code), { month: '2026-06' })).toEqual({ outcome, month: '2026-06' });
  });
});

describe('answerDefaultMonth', () => {
  it('answers the month the browser computed, and refuses anything else', async () => {
    const show = () => Promise.resolve(REPORT);

    expect(await answerDefaultMonth(show, '2026-06')).toMatchObject({ outcome: 'answered', month: '2026-06' });
    expect(await answerDefaultMonth(show, { month: '2026-06' })).toEqual({ outcome: 'refused' });
  });
});

describe('answerBudgetPlan', () => {
  it('answers with the plan of the month, or says why not', async () => {
    const show = () => Promise.resolve(PLAN);

    expect(await answerBudgetPlan(show, { month: '2026-06' })).toEqual({
      outcome: 'answered',
      month: '2026-06',
      shown: PLAN,
    });
    expect(await answerBudgetPlan(show, { month: 'June' })).toEqual({ outcome: 'refused' });
    expect(await answerBudgetPlan(failing('DEPENDENCY_UNAVAILABLE'), { month: '2026-06' })).toEqual({
      outcome: 'unavailable',
      month: '2026-06',
    });
  });
});

describe('monthOfQuery', () => {
  it('is the month of a well-formed query alone', () => {
    expect(monthOfQuery({ month: '2026-06' })).toBe('2026-06');
    expect(monthOfQuery({ month: '' })).toBeUndefined();
  });
});

describe('keepBudget', () => {
  const request = { month: '2026-06', amounts: [{ account: ACCOUNT, amount: 100 }] };

  it('saves what was asked and says so', async () => {
    const saved: SaveBudgetRequest[] = [];

    const answer = await keepBudget((input) => {
      saved.push(input);
      return Promise.resolve();
    }, request);

    expect(answer).toEqual({ outcome: 'saved' });
    expect(saved).toEqual([request]);
  });

  it('fails a malformed request without saving', async () => {
    const saved: SaveBudgetRequest[] = [];

    const answer = await keepBudget((input) => {
      saved.push(input);
      return Promise.resolve();
    }, { month: '2026-06', amounts: [{ account: ACCOUNT, amount: 1.5 }] });

    expect(answer).toEqual({ outcome: 'failed' });
    expect(saved).toEqual([]);
  });

  it.each([
    ['INVALID_INPUT', 'refused'],
    ['INVALID_AMOUNT', 'tooLarge'],
    ['UNAUTHENTICATED', 'signedOut'],
    ['DEPENDENCY_UNAVAILABLE', 'failed'],
    ['CONFLICT', 'failed'],
  ] as const)('answers a save ending in %s as %s', async (code, outcome) => {
    expect(await keepBudget(failing(code), request)).toEqual({ outcome });
  });

  it('throws on a failure that is no domain error', async () => {
    await expect(keepBudget(() => Promise.reject(new Error('boom')), request)).rejects.toThrow('boom');
  });
});
