import type { AccountGroupId, AccountId, ChartOutput, Side } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { isLine, lineHoldingSubmit, linesOnDay, linesWithoutDay, offeredOn } from './lines-on-day';

const id = (tail: string): string => `01920000-0000-7000-8000-${tail.padStart(12, '0')}`;

const account = (
  tail: string,
  name: string,
  activeFrom: string,
  activeUntil: string | null,
  groupId: AccountGroupId | null = null,
) => ({
  id: id(tail) as AccountId,
  accountType: 'asset' as const,
  groupId,
  name,
  description: null,
  activeFrom,
  activeUntil,
});

const BANK = {
  id: id('b001') as AccountGroupId,
  accountType: 'asset' as const,
  name: 'Bank',
  description: null,
};

const CASH = account('c001', 'Cash', '2026-01-01', null);
const OLD_WALLET = account('c002', 'Old wallet', '2026-09-01', '2026-09-30');
const NEW_BANK = account('c003', 'New bank', '2026-10-01', null, BANK.id);

const CHART: ChartOutput = [
  { kind: 'account', account: CASH },
  { kind: 'account', account: OLD_WALLET },
  { kind: 'group', group: BANK, accounts: [NEW_BANK] },
];

const line = (side: Side, account: { readonly id: AccountId }, amount: string) => ({
  side,
  account: account.id,
  amount,
});

const CREDIT_CASH = line('credit', CASH, '12500');
const DEBIT_WALLET = line('debit', OLD_WALLET, '500');
const DEBIT_BANK = line('debit', NEW_BANK, '12000');
const LINES = [CREDIT_CASH, DEBIT_WALLET, DEBIT_BANK];

describe('linesWithoutDay', () => {
  it('counts every line, an Account that ended included, and holds none back', () => {
    const lines = linesWithoutDay([CREDIT_CASH, DEBIT_WALLET]);
    expect(lines.counted).toEqual([DEBIT_WALLET, CREDIT_CASH]);
    expect(lines.notActive).toEqual([]);
    expect(lineHoldingSubmit(lines)).toBeUndefined();
  });
});

describe('offeredOn', () => {
  it('also offers an Account it is told to keep, though it is not active that day', () => {
    const offered = offeredOn(CHART, '2026-10-05', [OLD_WALLET.id]);
    expect(offered.ids).toEqual(new Set([CASH.id, OLD_WALLET.id, NEW_BANK.id]));
    expect(lineHoldingSubmit(linesOnDay(offered, [DEBIT_WALLET, CREDIT_CASH]))).toBeUndefined();
  });

  it('keeps an Account inside its group, and offers no other Account that is not active', () => {
    const offered = offeredOn(CHART, '2026-09-15', [NEW_BANK.id]);
    expect(offered.ids).toEqual(new Set([CASH.id, OLD_WALLET.id, NEW_BANK.id]));
    expect(offeredOn(CHART, '2026-10-05', [NEW_BANK.id]).ids).toEqual(new Set([CASH.id, NEW_BANK.id]));
  });

  it('offers the whole chart while no day is chosen', () => {
    expect(offeredOn(CHART, undefined).chart).toEqual(CHART);
    expect(offeredOn(CHART, '').ids).toEqual(new Set([CASH.id, OLD_WALLET.id, NEW_BANK.id]));
  });

  it('offers only the Accounts active on the day, and leaves out a group with none', () => {
    const offered = offeredOn(CHART, '2026-09-15');
    expect(offered.chart).toEqual([
      { kind: 'account', account: CASH },
      { kind: 'account', account: OLD_WALLET },
    ]);
    expect(offered.ids).toEqual(new Set([CASH.id, OLD_WALLET.id]));
  });

  it('keeps a group with the Accounts of it active on the day', () => {
    expect(offeredOn(CHART, '2026-10-05').chart).toEqual([
      { kind: 'account', account: CASH },
      { kind: 'group', group: BANK, accounts: [NEW_BANK] },
    ]);
  });
});

describe('offeredOn with Accounts kept', () => {
  it('offers a kept Account that is not active on the day, and no other', () => {
    const offered = offeredOn(CHART, '2026-09-15', [NEW_BANK.id]);

    expect(offered.ids).toEqual(new Set([CASH.id, OLD_WALLET.id, NEW_BANK.id]));
    expect(offered.chart).toEqual(CHART);
  });

  it('keeps a group only for the kept Accounts when none of its Accounts is active', () => {
    expect(offeredOn(CHART, '2026-09-15', []).ids).toEqual(new Set([CASH.id, OLD_WALLET.id]));
    expect(offeredOn(CHART, '2026-11-15', [OLD_WALLET.id]).ids).toEqual(
      new Set([CASH.id, OLD_WALLET.id, NEW_BANK.id]),
    );
  });

  it('offers the whole chart while no day is chosen, kept or not', () => {
    expect(offeredOn(CHART, undefined, [CASH.id]).chart).toEqual(CHART);
  });
});

describe('lineHoldingSubmit', () => {
  it('holds the submit by no line when every Account is active on the day', () => {
    expect(lineHoldingSubmit(linesOnDay(offeredOn(CHART, '2026-09-30'), [DEBIT_WALLET, CREDIT_CASH]))).toBeUndefined();
  });

  it('holds the submit by the first line not active on the day, debits first', () => {
    const lines = linesOnDay(offeredOn(CHART, '2026-09-15'), [
      line('credit', NEW_BANK, '1'),
      DEBIT_WALLET,
      DEBIT_BANK,
    ]);
    expect(lineHoldingSubmit(lines)).toBe(DEBIT_BANK);
  });

  it('lets a form with no line submit', () => {
    const none: typeof LINES = [];
    expect(lineHoldingSubmit(linesOnDay(offeredOn(CHART, '2026-09-15'), none))).toBeUndefined();
  });
});

describe('linesOnDay', () => {
  it('counts every line, debits first, and holds none back when each Account is active on the day', () => {
    const lines = linesOnDay(offeredOn(CHART, '2026-09-30'), [DEBIT_WALLET, CREDIT_CASH]);
    expect(lines).toEqual({ counted: [DEBIT_WALLET, CREDIT_CASH], notActive: [] });
  });

  it('leaves a line whose Account is not active on the day out of the count, and holds it back', () => {
    const lines = linesOnDay(offeredOn(CHART, '2026-10-05'), LINES);
    expect(lines).toEqual({ counted: [DEBIT_BANK, CREDIT_CASH], notActive: [DEBIT_WALLET] });
  });

  it('lists every line not active on the day in the form\'s order, debits first', () => {
    const lines = linesOnDay(offeredOn(CHART, '2026-09-15'), [
      line('credit', NEW_BANK, '1'),
      DEBIT_WALLET,
      DEBIT_BANK,
    ]);
    expect(lines.notActive).toEqual([DEBIT_BANK, line('credit', NEW_BANK, '1')]);
    expect(lines.counted).toEqual([DEBIT_WALLET]);
  });

  it('treats a line whose Account is not in the chart as not active', () => {
    const gone = { side: 'debit' as const, account: id('dead') as AccountId, amount: '1' };
    const lines = linesOnDay(offeredOn(CHART, undefined), [gone, CREDIT_CASH]);
    expect(lines).toEqual({ counted: [CREDIT_CASH], notActive: [gone] });
  });

  it('holds no line back when there is none', () => {
    expect(linesOnDay(offeredOn(CHART, '2026-09-15'), [])).toEqual({ counted: [], notActive: [] });
  });
});

describe('isLine', () => {
  it('matches a line on the same Side naming the same Account, and no other', () => {
    const matches = isLine('debit', CASH.id);
    expect(matches({ side: 'debit', account: CASH.id })).toBe(true);
    expect(matches({ side: 'credit', account: CASH.id })).toBe(false);
    expect(matches({ side: 'debit', account: OLD_WALLET.id })).toBe(false);
  });
});

describe('linesWithoutDay', () => {
  it('counts every line, debits first, and holds the submit by none, whatever its Account', () => {
    const lines = linesWithoutDay([CREDIT_CASH, DEBIT_WALLET, DEBIT_BANK]);

    expect(lines.counted).toEqual([DEBIT_WALLET, DEBIT_BANK, CREDIT_CASH]);
    expect(lines.notActive).toEqual([]);
    expect(lineHoldingSubmit(lines)).toBeUndefined();
  });
});
