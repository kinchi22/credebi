import type { AccountGroupId, AccountId, ChartOutput } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import {
  branchesOf,
  nameContains,
  offersAGroup,
  rowToFocus,
  ruledRunsOf,
  runsOf,
  shownInSection,
  type Run,
} from './chart-tree';

const id = (tail: string): string => `01920000-0000-7000-8000-${tail.padStart(12, '0')}`;

const BANK = id('b001') as AccountGroupId;

const account = (tail: string, name: string, activeUntil: string | null = null) => ({
  id: id(tail) as AccountId,
  accountType: 'asset' as const,
  groupId: BANK,
  name,
  description: null,
  activeFrom: '2026-01-01',
  activeUntil,
  fixed: false,
});

const CHECKING = account('c001', 'Checking');
const SAVINGS = account('c002', 'Savings');
const OLD_SAVINGS = account('c003', 'Old savings', '2026-06-30');
const IN_BANK = [CHECKING, SAVINGS, OLD_SAVINGS];

describe('branchesOf', () => {
  it('draws a tee before every shown Account but the last, and an elbow before the last', () => {
    expect(branchesOf(IN_BANK, () => true)).toEqual(
      new Map([
        [CHECKING.id, 'tee'],
        [SAVINGS.id, 'tee'],
        [OLD_SAVINGS.id, 'elbow'],
      ]),
    );
  });

  it('ends the tree at the last Account still shown when the ended one after it is hidden', () => {
    const shown = shownInSection({ showEnded: false, today: '2026-10-10' });

    expect(branchesOf(IN_BANK, shown)).toEqual(
      new Map([
        [CHECKING.id, 'tee'],
        [SAVINGS.id, 'elbow'],
      ]),
    );
  });

  it('keeps the ended Account last in the tree while ended Accounts are shown', () => {
    const shown = shownInSection({ showEnded: true, today: '2026-10-10' });

    expect(branchesOf(IN_BANK, shown).get(OLD_SAVINGS.id)).toBe('elbow');
  });

  it('ends the tree at the last Account that Find an account still matches', () => {
    expect(branchesOf(IN_BANK, nameContains(' check '))).toEqual(
      new Map([[CHECKING.id, 'elbow']]),
    );
    expect(branchesOf(IN_BANK, nameContains('SAV'))).toEqual(
      new Map([
        [SAVINGS.id, 'tee'],
        [OLD_SAVINGS.id, 'elbow'],
      ]),
    );
  });

  it('draws nothing for a group with no Account shown', () => {
    expect(branchesOf(IN_BANK, nameContains('cash')).size).toBe(0);
  });
});

describe('shownInSection', () => {
  it('hides an Account that has ended by today unless ended Accounts are shown', () => {
    expect(shownInSection({ showEnded: false, today: '2026-10-10' })(OLD_SAVINGS)).toBe(false);
    expect(shownInSection({ showEnded: false, today: '2026-06-30' })(OLD_SAVINGS)).toBe(true);
    expect(shownInSection({ showEnded: true, today: '2026-10-10' })(OLD_SAVINGS)).toBe(true);
  });

  it('hides any Account with an end day until today is known', () => {
    expect(shownInSection({ showEnded: false, today: undefined })(OLD_SAVINGS)).toBe(false);
    expect(shownInSection({ showEnded: false, today: undefined })(SAVINGS)).toBe(true);
  });
});

const group = (
  tail: string,
  name: string,
  accounts: readonly ReturnType<typeof account>[],
): Run => ({
  kind: 'group',
  group: {
    id: id(tail) as AccountGroupId,
    accountType: 'asset',
    name,
    description: null,
  },
  accounts,
});

const ungrouped = (...accounts: readonly ReturnType<typeof account>[]): Run => ({
  kind: 'accounts',
  accounts,
});

const CASH = ungrouped(account('d001', 'Cash'));
const RECEIVABLE = ungrouped(account('d002', 'Receivable'));
const BANK_RUN = group('b001', 'Bank', IN_BANK);
const CARDS = group('b002', 'Cards', [account('e001', 'Visa')]);
const PETTY = group('b003', 'Petty', [account('e002', 'Float')]);

const rulesOf = (runs: readonly Run[], shown: Parameters<typeof ruledRunsOf>[1]) =>
  ruledRunsOf(runs, shown).map(({ rules }) => rules);

describe('ruledRunsOf', () => {
  it('keeps every run in order', () => {
    expect(ruledRunsOf([CASH, BANK_RUN], () => false).map(({ run }) => run)).toEqual([
      CASH,
      BANK_RUN,
    ]);
  });

  it('bounds a group between ungrouped Accounts above and below, and leaves the ungrouped unruled', () => {
    expect(rulesOf([CASH, BANK_RUN, RECEIVABLE], () => true)).toEqual([
      { above: false, below: false },
      { above: true, below: true },
      { above: false, below: false },
    ]);
  });

  it('lets two groups that meet share one rule', () => {
    expect(rulesOf([CASH, CARDS, PETTY, RECEIVABLE], () => true)).toEqual([
      { above: false, below: false },
      { above: true, below: true },
      { above: false, below: true },
      { above: false, below: false },
    ]);
  });

  it('gives a group its own rule above when the group before it has no Account shown', () => {
    expect(
      rulesOf([CASH, CARDS, PETTY, RECEIVABLE], (shown) => shown.name !== 'Visa')[2],
    ).toEqual({ above: true, below: true });
  });

  it('lets groups meet across ungrouped Accounts that are not shown', () => {
    expect(
      rulesOf([RECEIVABLE, CARDS, CASH, PETTY, RECEIVABLE], (shown) => shown.name !== 'Cash')[3],
    ).toEqual({ above: false, below: true });
  });

  it('counts ungrouped Accounts as shown when only some of them are', () => {
    expect(
      rulesOf([CARDS, ungrouped(account('d001', 'Cash'), account('d002', 'Receivable')), PETTY], (shown) =>
        shown.name !== 'Cash',
      )[2],
    ).toEqual({ above: true, below: false });
  });

  it('draws no rule for a group that is the only run of its type', () => {
    expect(rulesOf([BANK_RUN], () => true)).toEqual([{ above: false, below: false }]);
  });

  it('draws no rule above a group first in its type', () => {
    expect(rulesOf([CARDS, CASH], () => true)[0]).toEqual({ above: false, below: true });
  });

  it('draws no rule below a group last in its type', () => {
    expect(rulesOf([CASH, CARDS], () => true)[1]).toEqual({ above: true, below: false });
  });

  it('keeps only the shared rule between two groups that make up their type', () => {
    expect(rulesOf([CARDS, PETTY], () => true)).toEqual([
      { above: false, below: true },
      { above: false, below: false },
    ]);
  });

  it('draws no rule above a group that a search leaves first in its type', () => {
    expect(rulesOf([CASH, CARDS, RECEIVABLE], (shown) => shown.name !== 'Cash')[1]).toEqual({
      above: false,
      below: true,
    });
  });

  it('draws no rule below a group that a search leaves last in its type', () => {
    expect(rulesOf([CASH, CARDS, RECEIVABLE], (shown) => shown.name !== 'Receivable')[1]).toEqual(
      { above: true, below: false },
    );
  });

  it('draws no rule above a group when the group before it is first in its type and has no Account shown', () => {
    expect(rulesOf([CARDS, PETTY, CASH], (shown) => shown.name !== 'Visa')[1]).toEqual({
      above: false,
      below: true,
    });
  });
});

describe('runsOf', () => {
  it('joins neighbouring ungrouped Accounts of a type into one run, keeps each group a run of its own, and leaves other types out', () => {
    const cash = account('f001', 'Cash');
    const petty = account('f002', 'Petty cash');
    const loan = { ...account('f003', 'Loan'), accountType: 'liability' as const };
    const receivable = account('f004', 'Receivable');
    const bank = {
      id: BANK,
      accountType: 'asset' as const,
      name: 'Bank',
      description: null,
    };

    expect(
      runsOf(
        [
          { kind: 'account', account: cash },
          { kind: 'account', account: petty },
          { kind: 'account', account: loan },
          { kind: 'group', group: bank, accounts: [...IN_BANK] },
          { kind: 'account', account: receivable },
        ],
        'asset',
      ),
    ).toEqual([
      { kind: 'accounts', accounts: [cash, petty] },
      { kind: 'group', group: bank, accounts: IN_BANK },
      { kind: 'accounts', accounts: [receivable] },
    ]);
  });
});

describe('offersAGroup', () => {
  it('offers a group when one holds an Account, wherever ungrouped Accounts fall around it', () => {
    expect(offersAGroup([BANK_RUN])).toBe(true);
    expect(offersAGroup([CASH, CARDS, RECEIVABLE])).toBe(true);
  });

  it('offers no group for a type whose Accounts are all ungrouped', () => {
    expect(offersAGroup([CASH])).toBe(false);
    expect(offersAGroup([])).toBe(false);
  });

  it('offers no group for a type whose groups hold no Account', () => {
    expect(offersAGroup([CASH, group('b004', 'Empty', [])])).toBe(false);
    expect(offersAGroup([group('b004', 'Empty', [])])).toBe(false);
  });
});

describe('rowToFocus', () => {
  const single = (tail: string, activeUntil: string | null = null) => ({
    kind: 'account' as const,
    account: { ...account(tail, tail, activeUntil), groupId: null },
  });
  const group = (tail: string, ...members: ReturnType<typeof account>[]) => ({
    kind: 'group' as const,
    group: { id: id(tail) as AccountGroupId, accountType: 'asset' as const, name: tail, description: null },
    accounts: members,
  });
  const FIRST = single('a1');
  const MIDDLE = single('a2');
  const LAST = single('a3');
  const ENDED = single('e1', '2026-06-30');
  const MEMBER = account('b1', 'Member');
  const hiding = { showEnded: false, today: '2026-10-10' };
  const showing = { showEnded: true, today: '2026-10-10' };
  const focusAfter = (before: ChartOutput, after: ChartOutput, gone: string, filter = hiding) =>
    rowToFocus(before, after, filter, { accountType: 'asset', id: gone });

  it('chooses the row below a deleted first or middle row', () => {
    const rows = [FIRST, MIDDLE, LAST];

    expect(focusAfter(rows, [MIDDLE, LAST], id('a1'))).toBe(id('a2'));
    expect(focusAfter(rows, [FIRST, LAST], id('a2'))).toBe(id('a3'));
  });

  it('chooses the nearest row above a deleted last row', () => {
    expect(focusAfter([FIRST, MIDDLE, LAST], [FIRST, MIDDLE], id('a3'))).toBe(id('a2'));
  });

  it('chooses no row when the only one has gone', () => {
    expect(focusAfter([FIRST], [], id('a1'))).toBeUndefined();
  });

  it('counts an Account group\'s heading below and above', () => {
    const bank = group('99');

    expect(focusAfter([FIRST, bank], [bank], id('a1'))).toBe(id('99'));
    expect(focusAfter([bank, LAST], [bank], id('a3'))).toBe(id('99'));
  });

  it('counts the Accounts of an Account group as rows after its heading', () => {
    const bank = group('99', MEMBER);

    expect(focusAfter([bank, LAST], [group('99'), LAST], MEMBER.id)).toBe(id('a3'));
    expect(focusAfter([FIRST, bank], [bank], id('a1'))).toBe(id('99'));
    expect(focusAfter([bank, LAST], [bank], id('a3'))).toBe(MEMBER.id);
  });

  it('passes over an ended Account that is not shown, below and above', () => {
    expect(focusAfter([FIRST, ENDED, LAST], [ENDED, LAST], id('a1'))).toBe(id('a3'));
    expect(focusAfter([FIRST, ENDED, LAST], [FIRST, ENDED], id('a3'))).toBe(id('a1'));
  });

  it('counts an ended Account that is shown', () => {
    expect(focusAfter([FIRST, ENDED], [ENDED], id('a1'), showing)).toBe(id('e1'));
  });

  it('passes over a neighbouring row that has gone too', () => {
    expect(focusAfter([FIRST, MIDDLE, LAST], [LAST], id('a1'))).toBe(id('a3'));
    expect(focusAfter([FIRST, MIDDLE, LAST], [FIRST], id('a3'))).toBe(id('a1'));
  });

  it('stays on an Account that is still shown, wherever it moved', () => {
    const moved = group('99', account('a1', 'a1'));

    expect(focusAfter([FIRST, MIDDLE, group('99')], [MIDDLE, moved], id('a1'))).toBe(id('a1'));
  });

  it('chooses the neighbour of the former place when an edit hides an Account and moves it', () => {
    const moved = group('99', account('a1', 'a1', '2026-06-30'));

    expect(focusAfter([FIRST, MIDDLE, group('99')], [MIDDLE, moved], id('a1'))).toBe(id('a2'));
  });

  it('chooses a row new since the dialog opened when no earlier row is left', () => {
    expect(focusAfter([FIRST], [MIDDLE, LAST], id('a1'))).toBe(id('a2'));
  });

  it('passes over a new row that is not shown', () => {
    expect(focusAfter([FIRST], [ENDED, LAST], id('a1'))).toBe(id('a3'));
  });

  it('chooses an earlier row over a row new since the dialog opened', () => {
    expect(focusAfter([FIRST, LAST], [MIDDLE, LAST], id('a1'))).toBe(id('a3'));
    expect(focusAfter([FIRST, LAST], [MIDDLE, FIRST], id('a3'))).toBe(id('a1'));
  });

  it('chooses no row of another Account type', () => {
    const elsewhere = { kind: 'account' as const, account: { ...LAST.account, accountType: 'equity' as const } };

    expect(focusAfter([FIRST, elsewhere], [elsewhere], id('a1'))).toBeUndefined();
  });
});
