import type { AccountId, ChartOutput, EntryTemplateId, EntryTemplateOutput, Money, Side } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { fillFromTemplate } from './entry-template-fill';
import { offeredOn } from './lines-on-day';

const id = (tail: string): string => `01920000-0000-7000-8000-${tail.padStart(12, '0')}`;

const account = (tail: string, name: string) => ({
  id: id(tail) as AccountId,
  accountType: 'asset' as const,
  groupId: null,
  name,
  description: null,
  activeFrom: '2026-01-01',
  activeUntil: null,
  fixed: false,
});

const CASH = account('c001', 'Cash');
const FOOD = account('c002', 'Food');
const SALARY = account('c003', 'Salary');
const CHART: ChartOutput = [CASH, FOOD, SALARY].map((each) => ({ kind: 'account', account: each }));

const line = (side: Side, owner: { readonly id: AccountId } | null, amount: number | null) => ({
  side,
  account: owner?.id ?? null,
  amount: amount === null ? null : (amount as Money),
});

const template = (lines: EntryTemplateOutput['lines']): EntryTemplateOutput => ({
  id: id('f001') as EntryTemplateId,
  title: 'Lunch',
  memo: 'with colleagues',
  lines,
  repeat: null,
});

const filled = (mode: 'two-line' | 'multi-line', source: EntryTemplateOutput) => {
  const result = fillFromTemplate(mode, source, CHART);
  if (result.outcome !== 'filled') throw new Error('expected the template to fill the form');
  return result;
};

describe('fillFromTemplate in Two-line mode', () => {
  it('carries the Title and memo and gives both lines the one amount', () => {
    const result = filled('two-line', template([line('debit', FOOD, 8000), line('credit', CASH, 8000)]));
    expect(result.title).toBe('Lunch');
    expect(result.memo).toBe('with colleagues');
    expect(result.lines).toEqual([
      { side: 'debit', account: FOOD.id, accountName: 'Food', amount: '8000' },
      { side: 'credit', account: CASH.id, accountName: 'Cash', amount: '8000' },
    ]);
  });

  it('takes the amount from whichever line gives one', () => {
    const fromCredit = filled('two-line', template([line('debit', FOOD, null), line('credit', CASH, 700)]));
    expect(fromCredit.lines.map((each) => each.amount)).toEqual(['700', '700']);
    const fromDebit = filled('two-line', template([line('debit', FOOD, 300), line('credit', CASH, null)]));
    expect(fromDebit.lines.map((each) => each.amount)).toEqual(['300', '300']);
  });

  it('leaves the amount blank when neither line gives one', () => {
    const result = filled('two-line', template([line('debit', FOOD, null), line('credit', CASH, null)]));
    expect(result.lines.map((each) => each.amount)).toEqual(['', '']);
  });

  it('leaves out the line of an Account the chart does not hold', () => {
    const stranger = account('d001', 'Stranger');
    const result = filled('two-line', template([line('debit', stranger, 700), line('credit', CASH, 700)]));
    expect(result.lines.map((each) => each.accountName)).toEqual(['Cash']);
  });

  it('lists the debit before the credit whatever order the template keeps', () => {
    const result = filled('two-line', template([line('credit', CASH, 5), line('debit', FOOD, 5)]));
    expect(result.lines.map((each) => each.side)).toEqual(['debit', 'credit']);
  });

  it('needs Multi-line mode when a Side has more than one line', () => {
    const result = fillFromTemplate(
      'two-line',
      template([line('debit', CASH, 9000), line('debit', FOOD, 3500), line('credit', SALARY, 12500)]),
      CHART,
    );
    expect(result).toEqual({ outcome: 'needs-multi-line' });
  });

  it('needs Multi-line mode when a Side has no line', () => {
    const result = fillFromTemplate('two-line', template([line('debit', CASH, 9000)]), CHART);
    expect(result).toEqual({ outcome: 'needs-multi-line' });
  });

  it('still fills the amount when both Accounts are gone, leaving both Sides to choose', () => {
    const result = filled('two-line', template([line('debit', null, 700), line('credit', null, 700)]));
    expect(result.lines).toEqual([]);
    expect(result.amount).toBe('700');
    expect(result.leftOut).toBe(2);
  });

  it('gives the amount of a template whose Accounts are all there', () => {
    const result = filled('two-line', template([line('debit', FOOD, null), line('credit', CASH, 450)]));
    expect(result.amount).toBe('450');
    expect(result.leftOut).toBe(0);
  });

  it('leaves out the line of an Account no longer in the chart', () => {
    const result = filled('two-line', template([line('debit', null, 700), line('credit', CASH, 700)]));
    expect(result.lines).toEqual([{ side: 'credit', account: CASH.id, accountName: 'Cash', amount: '700' }]);
  });
});

describe('fillFromTemplate in Multi-line mode', () => {
  it('keeps every line with its own amount, blank ones included, in the template order', () => {
    const result = filled(
      'multi-line',
      template([line('debit', FOOD, 500), line('debit', CASH, null), line('credit', SALARY, 1500)]),
    );
    expect(result.lines).toEqual([
      { side: 'debit', account: FOOD.id, accountName: 'Food', amount: '500' },
      { side: 'debit', account: CASH.id, accountName: 'Cash', amount: '' },
      { side: 'credit', account: SALARY.id, accountName: 'Salary', amount: '1500' },
    ]);
  });

  it('fills a template of one debit and one credit as two lines', () => {
    const result = filled('multi-line', template([line('debit', FOOD, 2200), line('credit', CASH, 2200)]));
    expect(result.lines).toHaveLength(2);
  });

  it('leaves out a line whose Account the chart does not hold', () => {
    const stranger = account('d001', 'Stranger');
    const result = filled('multi-line', template([line('debit', stranger, 700), line('credit', CASH, 700)]));
    expect(result.lines.map((each) => each.accountName)).toEqual(['Cash']);
  });

  it('leaves out the lines whose Account is gone, and says a line was left out', () => {
    const result = filled(
      'multi-line',
      template([line('debit', null, 700), line('debit', FOOD, 300), line('credit', CASH, 1000)]),
    );
    expect(result.lines.map((each) => each.accountName)).toEqual(['Food', 'Cash']);
    expect(result.leftOut).toBe(1);
    expect(result.amount).toBe('');
  });

  it('says nothing was left out when every line has its Account', () => {
    const result = filled('multi-line', template([line('debit', FOOD, 5), line('credit', CASH, 5)]));
    expect(result.leftOut).toBe(0);
  });
});

describe('the Accounts an edited template keeps', () => {
  it('are offered on today although one of them is not active today', () => {
    const wallet = { ...account('c004', 'Old wallet'), activeUntil: '2026-01-31', fixed: false };
    const chart: ChartOutput = [CASH, wallet].map((each) => ({ kind: 'account', account: each }));
    const source = template([line('debit', wallet, 5), line('credit', CASH, 5)]);
    const result = fillFromTemplate('two-line', source, chart);
    const kept = result.outcome === 'filled' ? result.lines.map((each) => each.account) : [];

    expect(offeredOn(chart, '2026-12-21', []).ids.has(wallet.id)).toBe(false);
    expect(offeredOn(chart, '2026-12-21', kept).ids).toEqual(new Set([CASH.id, wallet.id]));
  });
});
