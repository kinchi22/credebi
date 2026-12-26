import { budgetPlanSchema, domainError, type BudgetQuery, type SaveBudgetRequest } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { answerBudgetPlan, keepBudget } from './budget';
import { toTrpcError } from './domain-error';

const ACCOUNT = '01920000-0000-7000-8000-00000000c001';
const PLAN = budgetPlanSchema.parse({ revenue: [], expense: [], hasLastMonth: false });

const failing = (code: Parameters<typeof domainError>[0]) => () => Promise.reject(toTrpcError(domainError(code, 'No.')));

describe('answerBudgetPlan', () => {
  it('asks for the month the query holds', async () => {
    const asked: BudgetQuery[] = [];

    await answerBudgetPlan((query) => {
      asked.push(query);
      return Promise.resolve(PLAN);
    }, { month: '2026-06', other: 'ignored' });

    expect(asked).toEqual([{ month: '2026-06' }]);
  });

  it('refuses a month that is not one, asking for nothing', async () => {
    const asked: BudgetQuery[] = [];

    const answer = await answerBudgetPlan((query) => {
      asked.push(query);
      return Promise.resolve(PLAN);
    }, { month: '2026-13' });

    expect(answer).toEqual({ outcome: 'refused' });
    expect(asked).toEqual([]);
  });

  it('answers with the plan of the month, or says why not', async () => {
    const show = () => Promise.resolve(PLAN);

    expect(await answerBudgetPlan(show, { month: '2026-06' })).toEqual({
      outcome: 'answered',
      month: '2026-06',
      shown: PLAN,
    });
    expect(await answerBudgetPlan(failing('INVALID_INPUT'), { month: '2026-06' })).toEqual({
      outcome: 'refused',
      month: '2026-06',
    });
    expect(await answerBudgetPlan(failing('DEPENDENCY_UNAVAILABLE'), { month: '2026-06' })).toEqual({
      outcome: 'unavailable',
      month: '2026-06',
    });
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
