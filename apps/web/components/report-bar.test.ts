import { type AccountGroupId, type AccountId, type Money, type StatementSectionOutput } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { barLength, figureWidthsOf, isBroken, scaleOfAmounts, scaleOfSection, scaleWithBreaksOfSection } from './report-bar';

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

const ungrouped = (...amounts: readonly number[]) =>
  section(0, amounts.map((amount, index) => account(`Account ${String(index)}`, amount)));

const brokenScaleOfSection = (of: StatementSectionOutput): number => scaleWithBreaksOfSection(of).scale;

describe('the scale of a section that may break its bars', () => {
  const EXAMPLES = [
    { amounts: [835, 90, 50, 25], scale: 90, broken: [835] },
    { amounts: [10_000, 1000, 100, 90, 80], scale: 1000, broken: [10_000] },
    { amounts: [1000, 900, 100, 90, 80], scale: 100, broken: [1000, 900] },
    { amounts: [1000, 900, 800, 5], scale: 1000, broken: [] },
    { amounts: [1_000_000, 1], scale: 1_000_000, broken: [] },
    { amounts: [100, 80, 60, 1, 1, 1, 1], scale: 1, broken: [100, 80, 60] },
  ];

  it.each(EXAMPLES)('is $scale for the amounts $amounts', ({ amounts, scale }) => {
    expect(brokenScaleOfSection(ungrouped(...amounts))).toBe(scale);
  });

  it.each(EXAMPLES)('leaves no unbroken amount above the scale, for $amounts', ({ amounts, broken }) => {
    const { scale, hasBreak } = scaleWithBreaksOfSection(ungrouped(...amounts));
    const unbroken = amounts.filter((amount) => !isBroken(money(amount), scale));
    expect(amounts.filter((amount) => isBroken(money(amount), scale))).toEqual(broken);
    expect(Math.max(...unbroken)).toBe(scale);
    expect(hasBreak).toBe(broken.length > 0);
  });

  it('breaks at exactly 5 times the next amount and not just under', () => {
    expect(brokenScaleOfSection(ungrouped(500, 100, 90))).toBe(100);
    expect(brokenScaleOfSection(ungrouped(499, 100, 90))).toBe(499);
  });

  it('does not depend on the order of the rows', () => {
    expect(brokenScaleOfSection(ungrouped(50, 835, 25, 90))).toBe(90);
  });

  it('never parts equal amounts', () => {
    expect(brokenScaleOfSection(ungrouped(500, 500, 100, 100, 100))).toBe(100);
    expect(brokenScaleOfSection(ungrouped(100, 100, 100))).toBe(100);
  });

  it('needs more Accounts below the gap than above it', () => {
    expect(brokenScaleOfSection(ungrouped(500, 500, 100, 100))).toBe(500);
  });

  it('counts an Account group and its Account as one Account, and breaks both', () => {
    expect(
      brokenScaleOfSection(
        section(0, [group('Property', 835, [['Apartment', 835]]), account('Cash', 90), account('Bank', 50)]),
      ),
    ).toBe(90);
  });

  it('breaks a group far larger than any single Account', () => {
    const loans = ['Mortgage', 'Car', 'Overdraft', 'Student', 'Family'].map((name) => [name, 100] as const);
    expect(brokenScaleOfSection(section(0, [group('Loans', 500, loans), account('Card', 100)]))).toBe(100);
  });

  it('decides with the Accounts of a Collapsed group', () => {
    const living = group('Living', 120, [['Cash', 90], ['Bank', 30]]);
    expect(brokenScaleOfSection(section(0, [account('Gold', 835), living]))).toBe(120);
  });

  it('ignores amounts of 0 or less, for the gap and for the counts', () => {
    expect(brokenScaleOfSection(ungrouped(835, 90, 0, -40))).toBe(835);
    expect(brokenScaleOfSection(ungrouped(835, 90, 50, 0, -900))).toBe(90);
  });

  it('is 0 for an empty section', () => {
    expect(brokenScaleOfSection(section(0, []))).toBe(0);
  });

  it('breaks at the highest gap only, however large the next one is', () => {
    const amounts = [90_000, 7000, 1300, 250, 240, 10, 9, 8, 7, 6, 5, 4];
    const scale = brokenScaleOfSection(ungrouped(...amounts));
    expect(scale).toBe(7000);
    expect(amounts.filter((amount) => amount > scale && amount < 5 * scale)).toEqual([]);
  });

  it('breaks an Account group alone above the gap, and none of the Accounts inside it', () => {
    const living = ['A', 'B', 'C', 'D', 'E', 'F'].map((name) => [name, 1000] as const);
    const small = Array.from({ length: 7 }, (_, index) => account(`Small ${String(index)}`, 10));
    expect(brokenScaleOfSection(section(0, [group('Living', 6000, living), ...small]))).toBe(1000);
  });

  it('breaks only the dominant Property among balances that are large in their own right', () => {
    const rows = [
      group('Cash and deposits', 4_517_901, [
        ['Bank deposits', 4_300_000],
        ['Cash', 150_000],
        ['Savings box', 67_901],
      ]),
      account('Code payments', 47_373),
      account('Foreign currency', 203_052),
      group('Investments', 8_753_810, [
        ['Brokerage', 3_654_230],
        ['Pension fund', 5_099_580],
      ]),
      group('Property', 69_860_000, [['Apartment', 69_860_000]]),
      account('Other', 286_900),
    ];
    expect(brokenScaleOfSection(section(0, rows))).toBe(8_753_810);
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
