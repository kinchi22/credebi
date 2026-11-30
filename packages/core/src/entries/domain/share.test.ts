import { describe, expect, it } from 'vitest';
import { type Money } from '@repo/contracts';
import { shareOfTotal } from './share';

const money = (amount: number): Money => amount as Money;

describe('shareOfTotal', () => {
  it('is nothing while the type total is 0', () => {
    expect(shareOfTotal(money(500), money(0))).toBeUndefined();
    expect(shareOfTotal(money(0), money(0))).toBeUndefined();
  });

  it('is the row total as a percentage of the type total', () => {
    expect(shareOfTotal(money(100000), money(250000))).toBe(40);
    expect(shareOfTotal(money(50000), money(250000))).toBe(20);
    expect(shareOfTotal(money(0), money(250000))).toBe(0);
  });

  it('keeps the sign of the ratio', () => {
    expect(shareOfTotal(money(-50000), money(250000))).toBe(-20);
    expect(shareOfTotal(money(50000), money(-250000))).toBe(-20);
    expect(shareOfTotal(money(-50000), money(-250000))).toBe(20);
  });

  it('is not clamped above 100', () => {
    expect(shareOfTotal(money(500000), money(40000))).toBe(1250);
  });

  it('is not clamped below 0', () => {
    expect(shareOfTotal(money(-300000), money(100000))).toBe(-300);
  });
});
