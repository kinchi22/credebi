import { describe, expect, it } from 'vitest';
import { type EntryId, type Language } from '@repo/contracts';
import { isActiveOn, type Account } from '@repo/core/accounts';
import {
  MEMO_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  isReversal,
  type Entry,
} from '@repo/core/entries';
import { moneyToMinorUnits, sumMoney } from '@repo/core/money';
import { type LogicalBooks } from './books';
import { generateEdge, OWN_CASES, RECURRING_CASES, SHARED_CASES, type EdgeBooks } from './edge';
import { EDGE_PARTS, formatCatalog, type Case, type EdgePart } from './edge-catalog';
import { fitted } from './edge-cases-text';
import { digestOfScenario, generateBooks, seedUserParts } from './generate';
import { type RunParameters } from './scenario';
import { VOCABULARY } from './vocabulary';
import { EDGE_TEXT_KEYS } from './vocabulary-types';

function must<Value>(value: Value | undefined, what: string): Value {
  if (value === undefined) {
    throw new Error(`Expected ${what}`);
  }
  return value;
}

const LANGUAGES = ['en', 'ko', 'ja'] as const satisfies readonly Language[];

const parameters = (overrides: Partial<RunParameters> = {}): RunParameters => ({
  scenario: 'edge',
  version: 1,
  seed: 1,
  referenceDate: '2026-12-04',
  language: 'en',
  ...overrides,
});

function edgeOf(overrides: Partial<RunParameters> = {}): EdgeBooks {
  const generated = generateEdge(parameters(overrides));
  if (!generated.ok) {
    throw new Error(generated.error.message);
  }
  return generated.value;
}

const accountsOf = (books: LogicalBooks): readonly Account[] => [
  ...books.starting.accounts,
  ...books.added.accounts,
];

const CASE_IDS = [
  'leap-day',
  'non-leap-february',
  'month-boundary',
  'year-boundary',
  'future-and-backdated',
  'multi-line-entries',
  'corrections',
  'deletions-by-reversal',
  'active-period-boundaries',
  'empty-groups-and-ungrouped',
  'zero-and-negative-balances',
  'large-amounts',
  'zero-denominator',
  'shares-beyond-range',
  'long-text',
  'multilingual-text',
  'duplicate-titles-and-days',
  'ordering',
  'corrected-entry-ordering',
  'sparse-time-series',
  'blank-amount-template',
  'ended-account-template',
  'removed-account-template',
  'several-lines-template',
  'entry-template-limit',
  'budget-passed',
  'zero-budget-with-spending',
  'negative-actual',
  'account-ended-while-budgeted',
  'month-planned-at-a-loss',
  'unbudgeted-months',
  'recurring-month-end',
  'recurring-leap-yearly',
  'recurring-weekend-held-in-month',
  'recurring-missed-month',
  'recurring-entered-by-hand',
  'recurring-entered-ahead',
  'fixed-and-variable',
  'scale-break',
  'income-statement-trend',
  'account-trend-carried-balance',
  'account-trend-negative-day',
];

describe('the Edge Cases books', () => {
  it.each(LANGUAGES)('are generated in %s without any Case failing', (language) => {
    expect(generateEdge(parameters({ language })).ok).toBe(true);
  });

  it('give equal books for equal parameters and different books for any other', () => {
    const digests = [
      parameters(),
      parameters({ seed: 2 }),
      parameters({ referenceDate: '2026-12-05' }),
      parameters({ language: 'ko' }),
    ].map((each) => digestOfScenario(each));

    expect(digestOfScenario(parameters())).toEqual(digests[0]);
    expect(new Set(digests.map((digest) => digest.ok && digest.value)).size).toBe(digests.length);
  });

  it('name every Case the criteria list, once, in the catalog', () => {
    const ids = edgeOf().cases.map((each) => each.id);

    expect(ids.toSorted()).toEqual(CASE_IDS.toSorted());
    expect(new Set(ids).size).toBe(ids.length);
    expect(SHARED_CASES.length + OWN_CASES.length + RECURRING_CASES.length).toBe(CASE_IDS.length);
  });

  it('put every Case in the shared Seed User unless it has one of its own or is a Recurring one', () => {
    const { cases } = edgeOf({ language: 'ko' });

    for (const each of cases) {
      const own = OWN_CASES.find(({ id }) => id === each.id);
      const recurring = RECURRING_CASES.some(({ id }) => id === each.id);
      const part = recurring ? 'recurring-entries' : own?.id;
      expect(each.seedUser).toBe(part === undefined ? 'seed-edge-ko' : `seed-edge-${part}-ko`);
    }
    expect(EDGE_PARTS).toEqual([...OWN_CASES.map(({ part }) => part), 'recurring-entries']);
    expect(seedUserParts('edge')).toEqual([undefined, ...EDGE_PARTS]);
    expect(seedUserParts('typical')).toEqual([undefined]);
  });

  it('refuse a Seed User the Scenario does not hold', () => {
    expect(generateBooks({ ...parameters(), scenario: 'typical' }, 'large-amounts').ok).toBe(false);
    expect(generateBooks({ ...parameters(), scenario: 'empty' }, 'sparse-time-series').ok).toBe(false);
  });

  describe.each(LANGUAGES)('in %s', (language) => {
    const { parts } = edgeOf({ language });

    it('hold only Balanced Entries on Accounts their Active period holds on the day', () => {
      for (const { books } of parts) {
        const accounts = new Map(accountsOf(books).map((account) => [account.id, account]));
        for (const entry of books.entries) {
          const sum = (side: 'debit' | 'credit') =>
            sumMoney(entry.lines.filter((line) => line.side === side).map((line) => line.amount));
          expect(entry.lines.length).toBeGreaterThanOrEqual(2);
          expect(sum('debit')).toEqual({ ok: true, value: entry.total });
          expect(sum('credit')).toEqual({ ok: true, value: entry.total });
          for (const line of entry.lines) {
            const account = accounts.get(line.account);
            expect(account !== undefined && isActiveOn(account, entry.entryDate)).toBe(true);
          }
        }
      }
    });

    it('name every Account and Account group once, ignoring case, in each Seed User', () => {
      for (const { books } of parts) {
        const names = accountsOf(books).map((account) => account.name.toLowerCase());
        expect(new Set(names).size).toBe(names.length);
        const groups = [...books.starting.groups, ...books.added.groups].map(
          (group) => `${group.accountType}:${group.name.toLowerCase()}`,
        );
        expect(new Set(groups).size).toBe(groups.length);
      }
    });

    it('keep every Title and memo within its limit', () => {
      for (const { books } of parts) {
        for (const entry of books.entries) {
          expect(Array.from(entry.title).length).toBeLessThanOrEqual(TITLE_MAX_LENGTH);
          expect(Array.from(entry.memo).length).toBeLessThanOrEqual(MEMO_MAX_LENGTH);
        }
      }
    });
  });

  describe('the Cases of Budgets', () => {
    const { parts, cases } = edgeOf();

    it('print the Budgets they hold and the figures expected of the Budget page', () => {
      const loss = must(
        cases.find((each) => each.id === 'month-planned-at-a-loss'),
        'the loss Case',
      );
      const text = formatCatalog([['edge', 4]], [loss], 'Header');

      expect(text).toContain('Budgets:\n    2025-09: Planned loss pay 100, Planned loss rent 150');
      expect(text).toContain('Budget page 2025-09');
      expect(text).toContain('Net income budget -50 actual 30 no percentage');
      expect(text).toContain('total expense budget 150 actual 90 60%');
    });

    it('hold the Budget of June for an Account ended on 31 May', () => {
      const books = must(
        parts.find((each) => each.part === undefined),
        'the shared books',
      ).books;
      const ended = must(
        accountsOf(books).find((account) => account.name === VOCABULARY.en.edge.unbudgetedEndedAccount),
        'the ended Account',
      );

      expect(ended.activeUntil).toBe('2026-05-31');
      expect(
        books.budgets
          .filter(({ amounts }) => amounts.some((budget) => budget.account === ended.id && budget.amount > 0))
          .map(({ month }) => month),
      ).toEqual(['2026-06']);
    });

    it('print the Unbudgeted months expected of the Budget page', () => {
      const unbudgeted = must(
        cases.find((each) => each.id === 'unbudgeted-months'),
        'the Unbudgeted months Case',
      );

      const text = formatCatalog([['edge', 4]], [unbudgeted], 'Header');

      expect(text).toContain('Budget page 2026-03 to 2026-06');
      expect(text).toContain('Unbudgeted months: 2026-04, 2026-06');
    });

    it('hold the Budget of December for an Account ended on 15 November', () => {
      const books = must(
        parts.find((each) => each.part === undefined),
        'the shared books',
      ).books;
      const ended = must(
        accountsOf(books).find((account) => account.name === VOCABULARY.en.edge.endedBudgetAccount),
        'the ended Account',
      );

      expect(ended.activeUntil).toBe('2025-11-15');
      expect(
        books.budgets
          .filter(({ amounts }) => amounts.some((budget) => budget.account === ended.id))
          .map(({ month }) => month),
      ).toEqual(['2025-10', '2025-11', '2025-12']);
    });
  });

  describe('the Cases', () => {
    const { parts, cases } = edgeOf();
    const caseOf = (id: string): Case => {
      const found = cases.find((each) => each.id === id);
      if (found === undefined) {
        throw new Error(`No Case ${id}`);
      }
      return found;
    };
    const entriesOf = (part: EdgePart | undefined): readonly Entry[] =>
      must(
        parts.find((each) => each.part === part),
        'the books of the Seed User',
      ).books.entries;

    it('hold a grouped fixed and variable Account and an ungrouped fixed one, whose refund takes the fixed total below zero', () => {
      const shared = must(
        parts.find((each) => each.part === undefined),
        'the shared books',
      ).books;
      const names = VOCABULARY.en.edge;
      const found = (name: string) =>
        must(
          accountsOf(shared).find((account) => account.name === name),
          `the Account ${name}`,
        );
      const rent = found(names.fixedSpending);
      const variable = found(names.variableSpending);
      const insurance = found(names.looseFixedSpending);
      const group = must(
        shared.added.groups.find(({ name }) => name === names.splitGroup),
        'the group of the split',
      );

      expect([rent.fixed, variable.fixed, insurance.fixed]).toEqual([true, false, true]);
      expect([rent.groupId, variable.groupId, insurance.groupId]).toEqual([group.id, group.id, null]);
      expect(accountsOf(shared).filter(({ fixed }) => fixed)).toEqual([rent, insurance]);
      expect(formatCatalog([['edge', 8]], [caseOf('fixed-and-variable')], 'Header')).toContain(
        'total expense 60, fixed expense -30, variable expense 90',
      );
    });

    it('cut a quarter at both ends of the trend range, with a month of negative expense, an empty month and a quarter of negative Net income', () => {
      const text = formatCatalog([['edge', 10]], [caseOf('income-statement-trend')], 'Header');

      expect(text).toContain('Income statement trend 2025-02 to 2025-11 by quarter\n');
      expect(text).toContain('2025-02 to 2025-03 (partial): revenue 600, expense 250, Net income 350');
      expect(text).toContain('2025-04 to 2025-06: revenue 300, expense 750, Net income -450');
      expect(text).toContain('2025-10 to 2025-11 (partial): revenue 300, expense 40, Net income 260');
      expect(text).toContain('total: revenue 1800, expense 1260, Net income 540');
      expect(text).toContain('Income statement trend 2025-02 to 2025-11 by month\n');
      expect(text).toContain('2025-05: revenue 0, expense 0, Net income 0');
      expect(text).toContain('2025-08: revenue 0, expense -60, Net income 60');
      expect(caseOf('income-statement-trend').days).toEqual(expect.arrayContaining(['2025-01-31', '2025-12-01']));
    });

    it('print the Account trend of a carried balance with its Account, range and Title term', () => {
      const text = formatCatalog([['edge', 13]], [caseOf('account-trend-carried-balance')], 'Header');

      expect(text).toContain('Account trend of "Daily balance account" from 2026-02-01 to 2026-02-07, daily balance\n');
      expect(text).toContain('2026-02-01 500, 2026-02-02 380, 2026-02-03 380');
      expect(text).toContain('net change -70, last balance 430');
      expect(text).toContain(
        'Account trend of "Daily balance account" from 2026-02-01 to 2026-02-07, title "Daily groceries", daily change\n',
      );
      expect(text).toContain('2026-02-01 0, 2026-02-02 -120, 2026-02-03 0');
      expect(text.endsWith('net change -120')).toBe(true);
    });

    it('print the Account trend of an expense Account with a day below zero', () => {
      const text = formatCatalog([['edge', 13]], [caseOf('account-trend-negative-day')], 'Header');

      expect(text).toContain('Account trend of "Daily spending" from 2026-02-01 to 2026-02-07, daily amount\n');
      expect(text).toContain('2026-02-05 -70');
      expect(text).toContain('net change -30');
    });

    it('link each Reversal to the Entry it reverses, with the sides swapped, on the same day', () => {
      const entries = entriesOf(undefined);
      const reversals = entries.filter(isReversal);

      expect(reversals).toHaveLength(9);
      for (const reversal of reversals) {
        const reversed = must(
          entries.find((entry) => entry.id === reversal.reverses),
          'the reversed Entry',
        );
        expect(reversal.entryDate).toBe(reversed.entryDate);
        expect(reversal.total).toBe(reversed.total);
        expect(
          reversal.lines.map((line) => [line.account, line.amount, line.side]),
        ).toEqual(
          reversed.lines.map((line) => [line.account, line.amount, line.side === 'debit' ? 'credit' : 'debit']),
        );
        expect(reversal.enteredAt.getTime()).toBeGreaterThan(reversed.enteredAt.getTime());
      }
      expect(new Set(reversals.map((reversal) => reversal.reverses)).size).toBe(9);
    });

    it('record each Correction as the Reversal and the replacement that share its moment, the replacement keeping the Entered at of the first Entry', () => {
      const shared = must(
        parts.find((each) => each.part === undefined),
        'the shared books',
      );
      const { entries } = shared.books;
      const byId = (id: EntryId): Entry => must(entries.find((entry) => entry.id === id), `the Entry ${id}`);

      expect(shared.corrections).toHaveLength(7);
      for (const { reversal, replacement } of shared.corrections) {
        const reversing = byId(reversal);
        const replacing = byId(replacement);
        if (!isReversal(reversing)) {
          throw new Error(`Entry ${reversal} is no Reversal`);
        }
        const reversed = byId(reversing.reverses);

        expect(isReversal(replacing)).toBe(false);
        expect(replacing.createdAt.getTime()).toBe(reversing.createdAt.getTime());
        expect(replacing.createdAt.getTime()).toBeGreaterThan(reversed.createdAt.getTime());
        expect(replacing.enteredAt).toEqual(reversed.enteredAt);
      }
    });

    it('enter a backdated Entry long after its day and a future Entry before the reference date', () => {
      const entries = entriesOf('future-and-backdated').toSorted((first, second) =>
        first.entryDate.localeCompare(second.entryDate),
      );

      expect(entries.map((entry) => [entry.entryDate, entry.enteredAt.toISOString().slice(0, 10)])).toEqual([
        ['2025-10-30', '2026-12-03'],
        ['2025-11-09', '2026-12-03'],
        ['2026-12-05', '2026-11-29'],
        ['2027-04-03', '2026-12-02'],
      ]);
      for (const entry of entries.slice(2)) {
        expect(entry.enteredAt.toISOString().slice(0, 10) < '2026-12-04').toBe(true);
      }
    });

    it('count from the reference date for the days that depend on it', () => {
      const days = caseOf('future-and-backdated').days;

      expect(days).toEqual(['2025-10-30', '2025-11-09', '2026-12-05', '2027-04-03']);
    });

    describe.each(LANGUAGES)('the Scale break Case in %s', (language) => {
      const { parts, cases } = edgeOf({ language });
      const found = must(
        cases.find((each) => each.id === 'scale-break'),
        'the Scale break Case',
      );
      const books = must(
        parts.find((each) => each.part === 'scale-break'),
        'the books of its Seed User',
      ).books;
      const balances = must(
        found.expected.find((expectation) => expectation.kind === 'balances'),
        'its balances',
      );
      const held = (accountType: 'asset' | 'liability') =>
        (balances.accounts ?? [])
          .map(({ of, total: amount }) => ({
            account: must(
              accountsOf(books).find((account) => account.id === of.id),
              of.name,
            ),
            amount,
          }))
          .filter(({ account }) => account.accountType === accountType)
          .toSorted((first, second) => second.amount - first.amount);
      const ratiosToNext = (amounts: readonly number[]) =>
        amounts.slice(1).map((amount, index) => must(amounts[index], 'the larger amount') / amount);

      it.each([
        ['asset', 5, [1, 2]],
        ['liability', 5, [2]],
      ] as const)('holds %s balances, %i of them, each at least 5 times the next after places %j only', (accountType, count, places) => {
        const amounts = held(accountType).map(({ amount }) => amount);

        expect(amounts).toHaveLength(count);
        expect(ratiosToNext(amounts).flatMap((ratio, index) => (ratio >= 5 ? [index + 1] : []))).toEqual(places);
      });

      it('holds liability balances each at least 1.5 times the next', () => {
        for (const ratio of ratiosToNext(held('liability').map(({ amount }) => amount))) {
          expect(ratio).toBeGreaterThanOrEqual(1.5);
        }
      });

      it('holds its dominant asset alone in an Account group whose total it states', () => {
        const [dominant, ...small] = held('asset');
        const [group] = balances.groups ?? [];

        expect(group?.total).toBe(dominant?.amount);
        expect(dominant?.account.groupId).toBe(group?.of.id);
        expect(small.map(({ account }) => account.groupId)).not.toContain(group?.of.id);
        expect(formatCatalog([['edge', 7]], [found], 'Header')).toContain(
          `Account groups: ${String(group?.of.name)} ${String(dominant?.amount)}`,
        );
      });
    });

    it('reach the largest and smallest amount, four lines in an Entry, and the longest Title and memo', () => {
      const lines = entriesOf(undefined).map((entry) => entry.lines.length);
      const totals = entriesOf('large-amounts').map((entry) => moneyToMinorUnits(entry.total));
      const largest = totals.reduce((most, each) => (each > most ? each : most));
      const smallest = totals.reduce((least, each) => (each < least ? each : least));

      expect(Math.max(...lines)).toBe(4);
      expect(largest).toBe(4_000_000_000_000_000);
      expect(smallest).toBe(1);
      expect(
        entriesOf(undefined).some((entry) => Array.from(entry.title).length === TITLE_MAX_LENGTH),
      ).toBe(true);
      expect(
        entriesOf(undefined).some((entry) => Array.from(entry.memo).length === MEMO_MAX_LENGTH),
      ).toBe(true);
    });

    describe.each(LANGUAGES)('the frequent entries in %s', (language) => {
      const { parts, cases } = edgeOf({ language });
      const templatesOf = (part: EdgePart | undefined) =>
        must(
          parts.find((each) => each.part === part),
          'the books of the Seed User',
        ).books.templates;
      const shared = templatesOf(undefined);
      const chartOf = (part: EdgePart | undefined) =>
        accountsOf(
          must(
            parts.find((each) => each.part === part),
            'the books of the Seed User',
          ).books,
        );
      const expectedOf = (id: string) =>
        must(
          cases.find((each) => each.id === id),
          `the Case ${id}`,
        ).expected.flatMap((expectation) => (expectation.kind === 'templates' ? expectation.templates : []));

      it('keep a blank amount blank, in a template with every amount blank and in one with one blank', () => {
        const amounts = expectedOf('blank-amount-template').map(({ lines }) => lines.map((line) => line.amount));

        expect(amounts).toEqual([
          [null, null],
          [12, null],
        ]);
        expect(shared.filter((template) => template.lines.some((line) => line.amount === null))).toHaveLength(2);
      });

      it('name an Account whose Active period ended before the reference date and that still holds an Entry', () => {
        const [template] = expectedOf('ended-account-template');
        const ended = must(
          chartOf(undefined).find((account) => account.id === template?.lines[0]?.account?.id),
          'the ended Account',
        );

        expect(ended.activeUntil).toBe('2025-12-31');
        expect(entriesOf(undefined).some((entry) => entry.lines.some((line) => line.account === ended.id))).toBe(
          true,
        );
        expect(
          shared.some((each) => each.lines.some((line) => line.account === ended.id)),
        ).toBe(true);
      });

      it('leave no Account in the line of a removed Account and no such Account in the chart', () => {
        const [template] = expectedOf('removed-account-template');
        const stored = must(
          shared.find((each) => each.title === template?.title),
          'the stored template',
        );

        expect(stored.lines.map((line) => line.account === null)).toEqual([true, false]);
        expect(chartOf(undefined).map((account) => account.name)).not.toContain(
          VOCABULARY[language].edge.tplRemovedAccount,
        );
      });

      it('hold several lines on a Side in one template', () => {
        const [template] = expectedOf('several-lines-template');

        expect(template?.lines.map((line) => line.side)).toEqual(['debit', 'debit', 'credit', 'credit']);
      });

      it('hold exactly 50 templates in the Seed User of the limit and fewer in the shared one', () => {
        const limit = templatesOf('entry-template-limit');

        expect(limit).toHaveLength(50);
        expect(new Set(limit.map((template) => template.title.toLowerCase())).size).toBe(50);
        expect(shared.length).toBeLessThan(50);
        expect(new Set(shared.map((template) => template.title.toLowerCase())).size).toBe(shared.length);
        for (const template of [...limit, ...shared]) {
          expect(Array.from(template.title).length).toBeLessThanOrEqual(TITLE_MAX_LENGTH);
        }
      });
    });

    it('state a purpose, Accounts, Entries, days and an expected result for every Case', () => {
      for (const each of cases) {
        expect(each.expected.length, each.id).toBeGreaterThan(0);
        expect(each.entries.length + each.templates.length, each.id).toBeGreaterThan(0);
        expect(each.days.length > 0, each.id).toBe(each.entries.length > 0);
        expect(each.accounts.length, each.id).toBeGreaterThan(0);
        expect(each.purpose.length, each.id).toBeGreaterThan(20);
      }
    });

    it('print every Case with its Seed User, Accounts, Entries, days and expected results', () => {
      const text = formatCatalog([['edge', 2]], [caseOf('leap-day')], 'Header');

      expect(text).toContain('Scenarios\n  edge (version 2)\n\nHeader\n\nleap-day');
      expect(text).toContain('Seed User: seed-edge-en');
      expect(text).toContain('Days: 2024-02-27, 2024-02-28, 2024-02-29, 2024-03-01');
      expect(text).toContain('2024-02-29 "Lunch on the leap day": debit Test spending 20, credit Test wallet 20');
      expect(text).toContain('Income statement 2024-02-29 to 2024-02-29');
      expect(text).toContain('Accounts: Test spending 20, Test income 500');
      expect(text).toContain('Entry search from "2024-02-29", to "2024-02-29", account "Test spending", latest day first');
      expect(text.endsWith('\n')).toBe(false);
    });
  });
});

describe('the Recurring entry Cases', () => {
  const rowsOf = (id: string, referenceDate: string) =>
    must(
      edgeOf({ referenceDate }).cases.find((each) => each.id === id),
      `the Case ${id}`,
    ).expected.flatMap((expectation) =>
      expectation.kind === 'recurring' ? expectation.rows.map(({ day, due }) => [day, due]) : [],
    );

  it.each([
    ['recurring-month-end', [['2025-12-31', true], ['2025-12-30', true], ['2026-02-28', true]]],
    ['recurring-leap-yearly', [['2025-02-28', true], ['2026-02-28', true], ['2028-02-29', false]]],
    ['recurring-weekend-held-in-month', [['2026-10-30', true], ['2027-05-03', false]]],
    ['recurring-missed-month', [['2026-11-01', true]]],
    ['recurring-entered-by-hand', [['2027-01-01', false]]],
    ['recurring-entered-ahead', [['2027-03-01', false]]],
  ])('%s states the day shown and whether it is due', (id, rows) => {
    expect(rowsOf(id, '2026-12-04')).toEqual(rows);
  });

  it('counts the days of the missed, hand-entered and dated-ahead Cases from the reference date', () => {
    expect(rowsOf('recurring-missed-month', '2030-03-15')).toEqual([['2030-02-01', true]]);
    expect(rowsOf('recurring-entered-by-hand', '2030-03-15')).toEqual([['2030-04-01', false]]);
    expect(rowsOf('recurring-entered-ahead', '2030-03-15')).toEqual([['2030-06-01', false]]);
  });

  it.each(['2020-01-15', '2026-02-28', '2031-12-31'])('are generated on %s', (referenceDate) => {
    expect(generateEdge(parameters({ referenceDate })).ok).toBe(true);
  });

  it('are printed with their rules and expected results', () => {
    const text = formatCatalog(
      [['edge', 6]],
      edgeOf().cases.filter((each) => each.id === 'recurring-month-end'),
      'Header',
    );

    expect(text).toContain('Seed User: seed-edge-recurring-entries-en');
    expect(text).toContain('every month from 2025-11-30, last day of the month, weekend stay');
    expect(text).toContain('Recurring entries on 2026-12-04');
    expect(text).toContain('shows 2025-12-31, due');
  });
});

describe('fitted', () => {
  it.each([
    ['a', 5, 'aaaaa'],
    ['ab-', 7, 'ab-ab-a'],
    ['\u{1F375}x', 3, '\u{1F375}x\u{1F375}'],
  ])('cuts %s to %i characters', (unit, length, expected) => {
    expect(fitted(unit, length)).toBe(expected);
  });
});

describe('the edge vocabulary', () => {
  it.each(LANGUAGES)('words every key in %s within the Title limit', (language) => {
    for (const key of EDGE_TEXT_KEYS) {
      const text = VOCABULARY[language].edge[key];
      expect(text.trim(), key).toBe(text);
      expect(Array.from(text).length, key).toBeGreaterThan(0);
      expect(Array.from(text).length, key).toBeLessThanOrEqual(TITLE_MAX_LENGTH);
    }
  });

  it('words Title keys that differ only in letter case differently in English', () => {
    expect(VOCABULARY.en.edge.coffee.toLowerCase()).toBe(VOCABULARY.en.edge.coffeeLower);
    expect(VOCABULARY.en.edge.coffee).not.toBe(VOCABULARY.en.edge.coffeeLower);
  });
});
