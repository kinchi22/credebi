import { describe, expect, it } from 'vitest';
import { type AccountId, type Money, type Side } from '@repo/contracts';
import { selectionSummary, type SelectedEntry } from './selection-summary';
import { type BalancedAccounts } from './account-balances';

const money = (amount: number): Money => amount as Money;
const id = (name: string): AccountId => name as AccountId;

const accounts: BalancedAccounts['accounts'] = [
  { id: id('cash'), name: 'Cash', accountType: 'asset' },
  { id: id('card'), name: 'Card', accountType: 'liability' },
  { id: id('capital'), name: 'Capital', accountType: 'equity' },
  { id: id('salary'), name: 'Salary', accountType: 'revenue' },
  { id: id('food'), name: 'Food', accountType: 'expense' },
  { id: id('unused'), name: 'Unused', accountType: 'expense' },
];
const chart: BalancedAccounts = { accounts };

const entry = (...lines: readonly (readonly [string, Side, number])[]): SelectedEntry => ({
  total: money(lines.filter(([, side]) => side === 'debit').reduce((sum, [, , amount]) => sum + amount, 0)),
  lines: lines.map(([account, side, amount]) => ({ account: id(account), side, amount: money(amount) })),
});

const netsOf = (selected: readonly SelectedEntry[]): readonly (readonly [string, number])[] => {
  const summary = selectionSummary(selected, chart);
  return summary.ok ? summary.value.balances.map(({ name, balance }) => [name, balance]) : [];
};

describe('selectionSummary', () => {
  it('adds the Entry totals of the selected Entries', () => {
    const summary = selectionSummary(
      [entry(['food', 'debit', 1200], ['cash', 'credit', 1200]), entry(['food', 'debit', 800], ['card', 'credit', 800])],
      chart,
    );
    expect(summary.ok && summary.value.total).toBe(2000);
  });

  it('is zero for nothing selected', () => {
    const summary = selectionSummary([], chart);
    expect(summary.ok && summary.value).toEqual({ total: 0, balances: [] });
  });

  it('nets each Account type by its Balance direction', () => {
    const selected = [
      entry(['cash', 'debit', 500], ['salary', 'credit', 500]),
      entry(['food', 'debit', 200], ['cash', 'credit', 200]),
      entry(['cash', 'debit', 300], ['card', 'credit', 300]),
      entry(['card', 'debit', 100], ['capital', 'credit', 100]),
    ];
    expect(netsOf(selected)).toEqual([
      ['Cash', 600],
      ['Card', 200],
      ['Capital', 100],
      ['Salary', 500],
      ['Food', 200],
    ]);
  });

  it('carries each Account type with its net', () => {
    const summary = selectionSummary([entry(['food', 'debit', 200], ['cash', 'credit', 200])], chart);
    expect(summary.ok && summary.value.balances).toEqual([
      { account: 'cash', name: 'Cash', accountType: 'asset', balance: -200 },
      { account: 'food', name: 'Food', accountType: 'expense', balance: 200 },
    ]);
  });

  it('lists an Account whose selected lines cancel out with a net of zero', () => {
    const selected = [entry(['cash', 'debit', 700], ['food', 'credit', 700]), entry(['food', 'debit', 700], ['cash', 'credit', 700])];
    expect(netsOf(selected)).toEqual([
      ['Cash', 0],
      ['Food', 0],
    ]);
  });

  it('nets an Entry naming one Account on both Sides', () => {
    const selected = [entry(['cash', 'debit', 900], ['cash', 'credit', 400], ['food', 'credit', 500])];
    expect(netsOf(selected)).toEqual([
      ['Cash', 500],
      ['Food', -500],
    ]);
  });

  it('lists Accounts in the order given, not the order of the lines', () => {
    const selected = [entry(['food', 'debit', 100], ['salary', 'credit', 100], ['cash', 'debit', 50], ['card', 'credit', 50])];
    expect(netsOf(selected).map(([name]) => name)).toEqual(['Cash', 'Card', 'Salary', 'Food']);
  });

  it('does not list an Account no selected line names', () => {
    expect(netsOf([entry(['food', 'debit', 100], ['cash', 'credit', 100])]).map(([name]) => name)).not.toContain('Unused');
  });

  it('refuses a line naming an Account outside the chart', () => {
    const summary = selectionSummary([entry(['ghost', 'debit', 100], ['cash', 'credit', 100])], chart);
    expect(!summary.ok && summary.error.code).toBe('NOT_FOUND');
  });

  it('refuses a total beyond the safe integer range', () => {
    const big = money(Number.MAX_SAFE_INTEGER);
    const summary = selectionSummary([entry(['food', 'debit', 1], ['cash', 'credit', 1]), { total: big, lines: [] }], chart);
    expect(!summary.ok && summary.error.code).toBe('INVALID_INPUT');
  });

  it('refuses lines on one Side that add beyond the safe integer range', () => {
    const lines = [
      { account: id('cash'), side: 'debit' as const, amount: money(Number.MAX_SAFE_INTEGER) },
      { account: id('cash'), side: 'debit' as const, amount: money(1) },
    ];
    const summary = selectionSummary([{ total: money(0), lines }], chart);
    expect(!summary.ok && summary.error.code).toBe('INVALID_INPUT');
  });

  it('names the missing Account in its refusal', () => {
    const summary = selectionSummary([entry(['ghost', 'debit', 100])], chart);
    expect(!summary.ok && summary.error.message).toContain('ghost');
  });

  it('refuses a net beyond the safe integer range', () => {
    const lines = [
      { account: id('cash'), side: 'debit' as const, amount: money(Number.MAX_SAFE_INTEGER) },
      { account: id('cash'), side: 'credit' as const, amount: money(-Number.MAX_SAFE_INTEGER) },
    ];
    const summary = selectionSummary([{ total: money(0), lines }], chart);
    expect(!summary.ok && summary.error.code).toBe('INVALID_INPUT');
  });

  it('refuses the overflow before it names an Account outside the chart', () => {
    const lines = [
      { account: id('ghost'), side: 'debit' as const, amount: money(Number.MAX_SAFE_INTEGER) },
      { account: id('ghost'), side: 'debit' as const, amount: money(1) },
    ];
    const summary = selectionSummary([{ total: money(0), lines }], chart);
    expect(!summary.ok && summary.error.code).toBe('INVALID_INPUT');
  });
});
