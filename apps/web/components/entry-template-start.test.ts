import type { AccountId, ChartOutput, EntryTemplateOutput, Money } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { formModeFor, startingTemplate, twoLineAmount } from './entry-template-start';

const id = (tail: string): AccountId => `01920000-0000-7000-8000-${tail.padStart(12, '0')}` as AccountId;

const account = (tail: string, name: string, activeUntil: string | null = null) => ({
  id: id(tail),
  accountType: 'asset' as const,
  groupId: null,
  name,
  description: null,
  activeFrom: '2026-01-01',
  activeUntil,
});

const CHART: ChartOutput = [
  { kind: 'account', account: account('c001', 'Cash') },
  { kind: 'account', account: account('c002', 'Food') },
  { kind: 'account', account: account('c003', 'Old wallet', '2026-01-31') },
];

const template = (lines: EntryTemplateOutput['lines']): EntryTemplateOutput => ({
  id: '01920000-0000-7000-8000-0000000000a1' as EntryTemplateOutput['id'],
  title: 'Lunch',
  memo: 'at work',
  lines,
});

const line = (side: 'debit' | 'credit', tail: string | null, amount: number | null) => ({
  side,
  account: tail === null ? null : id(tail),
  amount: amount === null ? null : (amount as Money),
});

describe('startingTemplate', () => {
  it('names each line from the chart and writes a blank amount as an empty string', () => {
    const start = startingTemplate(template([line('debit', 'c002', 1000), line('credit', 'c001', null)]), CHART);

    expect(start).toEqual({
      title: 'Lunch',
      memo: 'at work',
      lines: [
        { side: 'debit', account: id('c002'), accountName: 'Food', amount: '1000' },
        { side: 'credit', account: id('c001'), accountName: 'Cash', amount: '' },
      ],
    });
  });

  it('keeps a line whose Account is no longer active, as the chart still holds it', () => {
    const start = startingTemplate(template([line('debit', 'c003', 5), line('credit', 'c001', 5)]), CHART);

    expect(start.lines.map((each) => each.accountName)).toEqual(['Old wallet', 'Cash']);
  });

  it('leaves out a line with no Account and a line whose Account the chart does not hold', () => {
    const start = startingTemplate(
      template([line('debit', null, 5), line('debit', 'c999', 5), line('credit', 'c001', 5)]),
      CHART,
    );

    expect(start.lines.map((each) => each.accountName)).toEqual(['Cash']);
  });
});

describe('twoLineAmount', () => {
  it('is the amount either line gives, or blank', () => {
    const lines = (first: string, second: string) => [
      { side: 'debit' as const, account: id('c001'), accountName: 'Cash', amount: first },
      { side: 'credit' as const, account: id('c002'), accountName: 'Food', amount: second },
    ];

    expect(twoLineAmount(lines('', '700'))).toBe('700');
    expect(twoLineAmount(lines('700', ''))).toBe('700');
    expect(twoLineAmount(lines('', ''))).toBe('');
  });
});

describe('formModeFor', () => {
  const pair = template([line('debit', 'c001', 1), line('credit', 'c002', 1)]);
  const split = template([line('debit', 'c001', 1), line('debit', 'c002', 1), line('credit', 'c001', 2)]);

  it('keeps Two-line mode for a template of one line a Side, whatever Two-line mode is chosen', () => {
    expect(formModeFor(pair, 'two-line')).toBe('two-line');
    expect(formModeFor(pair, 'multi-line')).toBe('multi-line');
  });

  it('opens a template Two-line mode cannot hold in Multi-line mode', () => {
    expect(formModeFor(split, 'two-line')).toBe('multi-line');
  });
});
