import { describe, expect, it } from 'vitest';
import { type AccountId } from './accounts';
import { type Money } from './money';

const money = (amount: number): Money => amount as Money;

describe('the budget plan contract', () => {
  it('loads and carries whether each planned Account is fixed', async () => {
    const { toBudgetPlan } = await import('./budget');
    const row = {
      kind: 'account' as const,
      account: '01920000-0000-7000-8000-00000000c001' as AccountId,
      name: 'Rent',
      budget: money(5),
      lastBudget: money(7),
      lastActual: money(2),
    };
    const plan = { revenue: [{ ...row, fixed: false }], expense: [{ ...row, fixed: true }], hasLastMonth: false };

    expect(toBudgetPlan(plan)).toEqual(plan);
  });
});
