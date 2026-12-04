import { describe, expect, it } from 'vitest';
import { type Language } from '@repo/contracts';
import { isActiveOn, type Account } from '@repo/core/accounts';
import {
  MEMO_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  daysAfter,
  makeReversal,
  type Entry,
} from '@repo/core/entries';
import { type LogicalBooks } from './books';
import { generateEdge, OWN_CASES, SHARED_CASES, type EdgeBooks } from './edge';
import { EDGE_PARTS, formatCatalog, type Case } from './edge-catalog';
import { fitted } from './edge-cases-text';
import { digestOfScenario, generateBooks, seedUserParts } from './generate';
import { type RunParameters } from './scenario';
import { VOCABULARY } from './vocabulary';
import { EDGE_TEXT_KEYS } from './vocabulary-types';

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
  'sparse-time-series',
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
    expect(SHARED_CASES.length + OWN_CASES.length).toBe(CASE_IDS.length);
  });

  it('put every Case in the shared Seed User unless it names a Seed User of its own', () => {
    const { cases } = edgeOf({ language: 'ko' });

    for (const each of cases) {
      const own = OWN_CASES.find(({ id }) => id === each.id);
      expect(each.seedUser).toBe(own === undefined ? 'seed-edge-ko' : `seed-edge-${own.id}-ko`);
    }
    expect(EDGE_PARTS).toEqual(OWN_CASES.map(({ part }) => part));
    expect(seedUserParts('edge')).toEqual([undefined, ...EDGE_PARTS]);
    expect(seedUserParts('typical')).toEqual([undefined]);
  });

  it('refuse a Seed User the Scenario does not hold', () => {
    expect(generateBooks(parameters(), 'no-such-case').ok).toBe(false);
    expect(generateBooks({ ...parameters(), scenario: 'typical' }, 'large-amounts').ok).toBe(false);
  });

  describe.each(LANGUAGES)('in %s', (language) => {
    const { parts } = edgeOf({ language });

    it('hold only Balanced Entries on Accounts their Active period holds on the day', () => {
      for (const { books } of parts) {
        const accounts = new Map(accountsOf(books).map((account) => [account.id, account]));
        for (const entry of books.entries) {
          const sum = (side: 'debit' | 'credit'): number =>
            entry.lines
              .filter((line) => line.side === side)
              .reduce((total, line) => total + line.amount, 0);
          expect(entry.lines.length).toBeGreaterThanOrEqual(2);
          expect(sum('debit')).toBe(sum('credit'));
          expect(entry.total).toBe(sum('debit'));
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

  describe('the Cases', () => {
    const { parts, cases } = edgeOf();
    const caseOf = (id: string): Case => {
      const found = cases.find((each) => each.id === id);
      if (found === undefined) {
        throw new Error(`No Case ${id}`);
      }
      return found;
    };
    const entriesOf = (part: string | undefined): readonly Entry[] =>
      parts.find((each) => each.part === part)?.books.entries ?? [];
    const titled = (entries: readonly Entry[], title: string): readonly Entry[] =>
      entries.filter((entry) => entry.title === title);

    it('link a Reversal to the Entry it reverses for each deletion and each step of a Correction', () => {
      const entries = entriesOf(undefined);
      const reversals = entries.filter((entry) => 'reverses' in entry);

      for (const reversal of reversals) {
        const reversed = entries.find(
          (entry) => 'reverses' in reversal && entry.id === reversal.reverses,
        );
        expect(reversed).toBeDefined();
        expect(reversal).toMatchObject(
          makeReversal(reversed as Entry, {
            id: reversal.id,
            createdAt: reversal.createdAt,
            enteredAt: reversal.enteredAt,
          }),
        );
      }
      expect(reversals).toHaveLength(2 + 4);
    });

    it('keep the Entered at of the first Entry on the replacement of a Correction', () => {
      const entries = entriesOf(undefined);
      const replacements = titled(entries, VOCABULARY.en.edge.chainBill).filter(
        (entry) => !('reverses' in entry),
      );

      expect(replacements).toHaveLength(3);
      for (const replacement of replacements) {
        expect(replacement.enteredAt).toEqual(replacements[0]?.enteredAt);
      }
      const stamped = titled(entries, VOCABULARY.en.edge.chainBill).filter((entry) => 'reverses' in entry);
      for (const reversal of stamped) {
        expect(reversal.enteredAt.getTime()).toBeGreaterThan(replacements[0]?.enteredAt.getTime() ?? 0);
      }
    });

    it('enter a backdated Entry long after its day and a future Entry before the reference date', () => {
      const entries = entriesOf('future-and-backdated');
      const backdated = titled(entries, VOCABULARY.en.edge.backdatedBill);
      const scheduled = [VOCABULARY.en.edge.futureBill, VOCABULARY.en.edge.laterBill].flatMap((title) =>
        titled(entries, title),
      );

      expect(backdated).toHaveLength(1);
      for (const entry of backdated) {
        expect(daysAfter(entry.entryDate, 300) < entry.enteredAt.toISOString().slice(0, 10)).toBe(true);
      }
      expect(scheduled).toHaveLength(2);
      for (const entry of scheduled) {
        expect(entry.entryDate > '2026-12-04').toBe(true);
        expect(entry.enteredAt.toISOString().slice(0, 10) < '2026-12-04').toBe(true);
      }
    });

    it('count from the reference date for the days that depend on it', () => {
      const days = caseOf('future-and-backdated').days;

      expect(days).toContain(daysAfter('2026-12-04', 1));
      expect(days).toContain(daysAfter('2026-12-04', 120));
      expect(days).toContain(daysAfter('2026-12-04', -390));
    });

    it('reach the largest and smallest amount, four lines in an Entry, and the longest Title and memo', () => {
      const lines = entriesOf(undefined).map((entry) => entry.lines.length);
      const largest = Math.max(...entriesOf('large-amounts').map((entry) => entry.total));

      expect(Math.max(...lines)).toBe(4);
      expect(largest).toBe(4_000_000_000_000_000);
      expect(Math.min(...entriesOf('large-amounts').map((entry) => entry.total))).toBe(1);
      expect(
        entriesOf(undefined).some((entry) => Array.from(entry.title).length === TITLE_MAX_LENGTH),
      ).toBe(true);
      expect(
        entriesOf(undefined).some((entry) => Array.from(entry.memo).length === MEMO_MAX_LENGTH),
      ).toBe(true);
    });

    it('state a purpose, Accounts, Entries, days and an expected result for every Case', () => {
      for (const each of cases) {
        expect(each.expected.length, each.id).toBeGreaterThan(0);
        expect(each.entries.length, each.id).toBeGreaterThan(0);
        expect(each.days.length, each.id).toBeGreaterThan(0);
        expect(each.accounts.length, each.id).toBeGreaterThan(0);
        expect(each.purpose.length, each.id).toBeGreaterThan(20);
      }
    });

    it('print every Case with its Seed User, Accounts, Entries, days and expected results', () => {
      const text = formatCatalog([['edge', 1]], [caseOf('leap-day')], 'Header');

      expect(text).toContain('Scenarios\n  edge (version 1)\n\nHeader\n\nleap-day');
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
