import { type AccountGroupId, type AccountId, type Money, type StatementSectionOutput } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { barLength, figureWidthsOf, scaleOfAmounts, scaleOfSection } from './report-bar';

const money = (minorUnits: number): Money => minorUnits as Money;

const account = (name: string, total: number) => ({
  kind: 'account' as const,
  account: name as AccountId,
  name,
  total: money(total),
});

const group = (name: string, total: number, accounts: readonly (readonly [string, number])[]) => ({
  kind: 'group' as const,
  group: name as AccountGroupId,
  name,
  total: money(total),
  collapsed: true,
  accounts: accounts.map(([each, amount]) => ({ kind: 'account' as const, account: each as AccountId, name: each, total: money(amount) })),
});

const section = (total: number, rows: StatementSectionOutput['rows']): StatementSectionOutput => ({
  total: money(total),
  rows,
});

describe('the scale of a section', () => {
  it("is its largest Account or Account group row, leaving the section's total out", () => {
    expect(scaleOfSection(section(900, [account('Rent', 500), account('Food', 400)]))).toBe(500);
  });

  it("is a group's subtotal when that is the largest", () => {
    expect(scaleOfSection(section(900, [account('Rent', 500), group('Living', 700, [['Food', 400], ['Bus', 300]])]))).toBe(700);
  });

  it('counts the Accounts inside a group, even one above its subtotal', () => {
    expect(scaleOfSection(section(400, [group('Living', 400, [['Food', 1000], ['Refund', -600]])]))).toBe(1000);
  });

  it('is 0 when no amount is above 0', () => {
    expect(scaleOfSection(section(-200, [account('Refund', -200), account('Food', 0)]))).toBe(0);
    expect(scaleOfSection(section(0, []))).toBe(0);
  });
});

describe('the scale of amounts', () => {
  it('is the largest of them', () => {
    expect(scaleOfAmounts([money(200), money(800), money(-600)])).toBe(800);
  });
});

describe('the length of a bar', () => {
  it('is its amount over the scale', () => {
    expect(barLength(money(250), 1000)).toBe(0.25);
    expect(barLength(money(1000), 1000)).toBe(1);
  });

  it('has no minimum', () => {
    expect(barLength(money(1), 1_000_000)).toBe(0.000001);
  });

  it('is none for an amount of 0 or less', () => {
    expect(barLength(money(0), 1000)).toBeUndefined();
    expect(barLength(money(-500), 1000)).toBeUndefined();
    expect(barLength(money(0), 0)).toBeUndefined();
  });
});

describe("the characters a section's figures need", () => {
  it('counts the widest amount and Share, those of the Accounts inside a group and the total included', () => {
    expect(figureWidthsOf(section(1000, [group('Living', 1000, [['Food', 2500], ['Refund', -1500]])]))).toEqual({
      amount: '-1,500'.length,
      share: '-150.0%'.length,
    });
    expect(figureWidthsOf(section(1_000_000, [account('Rent', 5)]))).toEqual({
      amount: '1,000,000'.length,
      share: '0.0%'.length,
    });
  });

  it('takes a dash for each Share while the total is 0', () => {
    expect(figureWidthsOf(section(0, [account('Rent', 0)]))).toEqual({ amount: 1, share: 1 });
  });
});
