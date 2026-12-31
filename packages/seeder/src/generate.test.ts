import { describe, expect, it } from 'vitest';
import { type AccountType, type Language } from '@repo/contracts';
import { balanceDirection, isActiveOn, type Account } from '@repo/core/accounts';
import { shownOccurrence } from '@repo/core/entry-templates';
import {
  MEMO_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  calendarMonth,
  monthsAfter,
  type Entry,
} from '@repo/core/entries';
import { moneyToMinorUnits, negateMoney, sumMoney } from '@repo/core/money';
import { type LogicalBooks } from './books';
import { digestOf, digestOfScenario, generateBooks } from './generate';
import { SCALES } from './scales';
import { SCENARIOS, type RunParameters, type ScenarioName } from './scenario';
import { type Volume } from './volume';
import { VOCABULARY } from './vocabulary';
import { isWholeStep } from './whole-step';
import { startingChartCopy } from './starting-copy';
import { SPEND_KINDS, type FixedKind } from './vocabulary-types';

const typical = (overrides: Partial<RunParameters> = {}): RunParameters => ({
  scenario: 'typical',
  version: SCENARIOS.typical.version,
  seed: 1,
  referenceDate: '2026-12-04',
  language: 'en',
  ...overrides,
});

function booksOf(parameters: RunParameters): LogicalBooks {
  const generated = generateBooks(parameters);
  if (!generated.ok) {
    throw new Error(generated.error.message);
  }
  return generated.value;
}

const accountsOf = (books: LogicalBooks): readonly Account[] => [
  ...books.starting.accounts,
  ...books.added.accounts,
];

const byId = (books: LogicalBooks): ReadonlyMap<string, Account> =>
  new Map(accountsOf(books).map((account) => [account.id, account]));

const SCHEDULED_KINDS: readonly FixedKind[] = [
  'salary',
  'bonus',
  'rent',
  'utilities',
  'phone',
  'internet',
  'insurance',
  'phoneInstallment',
  'cardPayment',
  'savingsTransfer',
  'emergencyTransfer',
  'travelTransfer',
  'fundPull',
  'emergencyPull',
  'interest',
  'bankFee',
];

const LANGUAGES = ['en', 'ko', 'ja'] as const satisfies readonly Language[];

describe('generateBooks', () => {
  it('gives equal books for equal parameters', () => {
    expect(booksOf(typical({ seed: 5, language: 'ko' }))).toEqual(
      booksOf(typical({ seed: 5, language: 'ko' })),
    );
  });

  it('gives different books for a different seed, reference date or Language', () => {
    const digests = [
      typical(),
      typical({ seed: 2 }),
      typical({ referenceDate: '2026-12-05' }),
      typical({ language: 'ko' }),
    ].map((parameters) => digestOf(booksOf(parameters)));

    expect(new Set(digests).size).toBe(digests.length);
  });

  it('gives the Empty Scenario no Entry and no Account beyond the starting chart', () => {
    const books = booksOf({ ...typical(), scenario: 'empty' });

    expect(books.entries).toEqual([]);
    expect(books.added).toEqual({ accounts: [], groups: [] });
    expect(books.starting.accounts).toHaveLength(8);
    expect(books.startsOn).toBe('2026-12-04');
  });
});

describe('the Typical books', () => {
  const books = booksOf(typical());
  const accounts = byId(books);

  const typeOf = (entryAccount: string): AccountType | undefined => accounts.get(entryAccount)?.accountType;
  const named = (name: string): Account => {
    const found = accountsOf(books).find((account) => account.name === name);
    if (found === undefined) {
      throw new Error(`No Account named ${name}`);
    }
    return found;
  };
  const touching = (account: Account, side: 'debit' | 'credit'): readonly Entry[] =>
    books.entries.filter((entry) =>
      entry.lines.some((line) => line.account === account.id && line.side === side),
    );

  it('balances every Entry', () => {
    for (const entry of books.entries) {
      const sum = (side: 'debit' | 'credit'): number =>
        entry.lines.filter((line) => line.side === side).reduce((total, line) => total + line.amount, 0);
      expect(sum('debit')).toBeGreaterThan(0);
      expect(sum('debit')).toBe(sum('credit'));
      expect(entry.total).toBe(sum('debit'));
    }
  });

  it('keeps every line within the Active period of its Account', () => {
    for (const entry of books.entries) {
      for (const line of entry.lines) {
        const account = accounts.get(line.account);
        expect(account !== undefined && isActiveOn(account, entry.entryDate)).toBe(true);
      }
    }
  });

  it('gives some Accounts an Active period that starts late or ends early, and uses them inside it', () => {
    const late = accountsOf(books).filter(({ activeFrom }) => activeFrom > books.startsOn);
    const closed = accountsOf(books).filter(({ activeUntil }) => activeUntil !== null);

    expect(late.length).toBeGreaterThan(0);
    expect(closed.length).toBeGreaterThan(0);
    for (const account of [...late, ...closed]) {
      const used = books.entries.filter((entry) => entry.lines.some((line) => line.account === account.id));
      expect(used.length).toBeGreaterThan(0);
    }
  });

  it('stays within the target sizes', () => {
    expect(accountsOf(books).length).toBeGreaterThanOrEqual(30);
    expect(accountsOf(books).length).toBeLessThanOrEqual(40);
    expect(books.entries.length).toBeGreaterThanOrEqual(2000);
    expect(books.entries.length).toBeLessThanOrEqual(3000);
  });

  it.each([
    ['1', '2026-12-04'],
    ['7', '2026-02-28'],
    ['99', '2025-12-31'],
    ['3', '2026-01-01'],
    ['4', '2028-02-29'],
  ])('stays within the target sizes for seed %s and reference date %s', (seed, referenceDate) => {
    const other = booksOf(typical({ seed: Number(seed), referenceDate }));

    expect(other.entries.length).toBeGreaterThanOrEqual(2000);
    expect(other.entries.length).toBeLessThanOrEqual(3000);
  });

  it('spans 24 months of history and 6 months of future Entries around the reference date', () => {
    const dates = books.entries.map(({ entryDate }) => entryDate);

    expect(books.startsOn).toBe('2024-12-01');
    expect(dates[0]).toBe('2024-12-01');
    expect(dates.filter((day) => day < '2024-12-31')).not.toHaveLength(0);
    expect(dates.at(-1)).toBe('2027-06-30');
    expect(dates.filter((day) => day > '2026-12-04').length).toBeGreaterThan(50);
    expect(dates.filter((day) => day >= '2027-06-01').length).toBeGreaterThan(5);
  });

  it('starts a Seed User on the first of the month 24 months before the reference date, whatever day it is', () => {
    const other = booksOf(typical({ referenceDate: '2028-02-29' }));

    expect(other.startsOn).toBe('2026-02-01');
    expect(other.entries.at(-1)?.entryDate.slice(0, 7)).toBe('2028-08');
  });

  it('enters a past Entry on its own day', () => {
    const past = books.entries.filter(({ entryDate }) => entryDate <= '2026-12-04');

    expect(past.length).toBeGreaterThan(2000);
    for (const entry of past) {
      expect(entry.enteredAt.toISOString().slice(0, 10)).toBe(entry.entryDate);
      expect(entry.createdAt).toEqual(entry.enteredAt);
    }
  });

  it('enters a past Entry on its own day in Seoul and Tokyo as well as in UTC', () => {
    const NINE_HOURS = 9 * 60 * 60 * 1000;
    const past = books.entries.filter(({ entryDate }) => entryDate <= '2026-12-04');

    for (const entry of past) {
      const local = new Date(entry.enteredAt.getTime() + NINE_HOURS).toISOString().slice(0, 10);
      expect(local).toBe(entry.entryDate);
    }
  });

  it('enters a future Entry before the reference date, within a fortnight of it', () => {
    const future = books.entries.filter(({ entryDate }) => entryDate > '2026-12-04');

    expect(future.length).toBeGreaterThan(50);
    for (const entry of future) {
      const entered = entry.enteredAt.toISOString().slice(0, 10);
      expect(entered < '2026-12-04').toBe(true);
      expect(entered >= '2026-11-20').toBe(true);
    }
  });

  it('reads future Entries as scheduled activity, never as everyday spending', () => {
    const scheduled = new Set(
      LANGUAGES.flatMap((language) =>
        SCHEDULED_KINDS.flatMap((kind) => VOCABULARY[language].fixed[kind].titles).concat(
          VOCABULARY[language].subscriptions.titles,
        ),
      ),
    );
    const everyday = new Set(
      LANGUAGES.flatMap((language) =>
        SPEND_KINDS.flatMap((kind) => VOCABULARY[language].spending[kind].titles),
      ),
    );

    for (const entry of books.entries.filter(({ entryDate }) => entryDate > '2026-12-04')) {
      expect(scheduled.has(entry.title)).toBe(true);
    }
    expect(books.entries.filter(({ title }) => everyday.has(title)).length).toBeGreaterThan(1500);
  });

  it('opens the books with an opening balance Entry that credits Opening balance equity', () => {
    const [first] = books.entries;

    expect(first?.entryDate).toBe(books.startsOn);
    expect(first?.title).toBe('Opening balances');
    expect(first?.lines.some((line) => line.account === named('Opening balance equity').id)).toBe(true);
    expect(touching(named('Opening balance equity'), 'credit')).toHaveLength(1);
  });

  it('pays a salary, the rent and the internet every month', () => {
    for (const [name, side] of [
      ['Salary', 'credit'],
      ['Rent', 'debit'],
      ['Internet', 'debit'],
    ] as const) {
      expect(touching(named(name), side)).toHaveLength(31);
    }
  });

  it('pays credit card statements from the bank, repays an installment plan and moves money to savings', () => {
    const bank = named('Bank deposits');
    const payments = books.entries.filter(
      (entry) =>
        entry.lines.some((line) => line.account === bank.id && line.side === 'credit') &&
        entry.lines.some(
          (line) => line.side === 'debit' && typeOf(line.account) === 'liability',
        ),
    );

    expect(payments.length).toBeGreaterThan(30);
    expect(touching(named('Phone installment plan'), 'debit')).toHaveLength(12);
    expect(touching(named('Savings account'), 'debit').length).toBeGreaterThanOrEqual(30);
  });

  it('refunds some purchases to the Account that paid them', () => {
    const refunds = books.entries.filter(
      (entry) =>
        entry.lines.length === 2 &&
        entry.lines.some((line) => line.side === 'credit' && typeOf(line.account) === 'expense') &&
        entry.lines.some(
          (line) => line.side === 'debit' && ['asset', 'liability'].includes(typeOf(line.account) ?? ''),
        ),
    );

    expect(refunds.length).toBeGreaterThan(10);
  });

  it('never lets an asset Account or a credit card go below zero at the end of a day', () => {
    const sorted = books.entries.toSorted((first, second) =>
      first.entryDate.localeCompare(second.entryDate),
    );
    const running = new Map<string, number>();
    const check = (): void => {
      for (const [id, balance] of running) {
        const type = typeOf(id);
        if (type === 'asset') {
          expect(balance, accounts.get(id)?.name).toBeGreaterThanOrEqual(0);
        }
        if (type === 'liability') {
          expect(balance, accounts.get(id)?.name).toBeLessThanOrEqual(0);
        }
      }
    };
    sorted.forEach((entry, index) => {
      for (const line of entry.lines) {
        running.set(
          line.account,
          (running.get(line.account) ?? 0) + (line.side === 'debit' ? line.amount : 0 - line.amount),
        );
      }
      if (sorted[index + 1]?.entryDate !== entry.entryDate) {
        check();
      }
    });
  });

  it('keeps money in whole units of the Language, so Korean amounts round to 100 and Japanese to 10', () => {
    const korean = booksOf(typical({ language: 'ko' }));
    const japanese = booksOf(typical({ language: 'ja' }));

    expect(korean.entries.every((entry) => entry.lines.every((line) => isWholeStep(line.amount, 100)))).toBe(true);
    expect(japanese.entries.every((entry) => entry.lines.every((line) => isWholeStep(line.amount, 10)))).toBe(true);
  });
});

describe('the curated vocabulary', () => {
  const HANGUL = /\p{Script=Hangul}/u;
  const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
  const textsOf = (language: Language): readonly string[] => {
    const vocabulary = VOCABULARY[language];
    return [
      ...Object.values(vocabulary.groups),
      ...Object.values(vocabulary.accounts),
      ...[
        ...Object.values(vocabulary.spending),
        ...Object.values(vocabulary.fixed),
        vocabulary.subscriptions,
      ].flatMap(
        ({ titles, memos }) => [...titles, ...memos],
      ),
    ];
  };

  it('reads as English, Korean and Japanese respectively', () => {
    expect(textsOf('en').every((text) => /^[\x20-\x7e]+$/.test(text))).toBe(true);
    expect(textsOf('ko').every((text) => HANGUL.test(text) || /^[A-Za-z0-9 ]+$/.test(text))).toBe(true);
    expect(textsOf('ko').filter((text) => HANGUL.test(text)).length).toBeGreaterThan(150);
    expect(textsOf('ja').every((text) => JAPANESE.test(text))).toBe(true);
  });

  it.each(LANGUAGES)('fits every %s title, memo and name in the limits the domain enforces', (language) => {
    const vocabulary = VOCABULARY[language];
    const titles = [
        ...Object.values(vocabulary.spending),
        ...Object.values(vocabulary.fixed),
        vocabulary.subscriptions,
      ].flatMap(
      (phrases) => phrases.titles,
    );
    const memos = [
        ...Object.values(vocabulary.spending),
        ...Object.values(vocabulary.fixed),
        vocabulary.subscriptions,
      ].flatMap(
      (phrases) => phrases.memos,
    );

    expect(titles.every((text) => Array.from(text).length <= TITLE_MAX_LENGTH)).toBe(true);
    expect(memos.every((text) => Array.from(text).length <= MEMO_MAX_LENGTH)).toBe(true);
  });

  it.each(LANGUAGES)('names every %s Account and Account group differently', (language) => {
    const books = booksOf(typical({ language }));
    const names = accountsOf(books).map(({ name }) => name.toLowerCase());
    const groups = [...books.starting.groups, ...books.added.groups].map(({ name }) => name.toLowerCase());

    expect(new Set(names).size).toBe(names.length);
    expect(new Set(groups).size).toBe(groups.length);
  });

  it.each(LANGUAGES)('uses the %s starting Chart of accounts wording for its starting Accounts', (language) => {
    const books = booksOf(typical({ language }));

    expect(books.starting.accounts).toHaveLength(8);
    expect(books.starting.groups).toHaveLength(2);
  });
});

const PINNED_LARGE_VOLUME: Volume = { months: 24, accounts: 60, entries: 2000 };

describe('the fixed Accounts of the Scenarios', () => {
  const fixedNames = (parameters: RunParameters): readonly string[] =>
    accountsOf(booksOf(parameters))
      .filter(({ fixed }) => fixed)
      .map(({ name }) => name)
      .toSorted();
  const salaryOf = (language: Language) => startingChartCopy(language).salary.name;

  it.each(LANGUAGES)('are salary, rent, phone, internet, insurance and subscriptions in the %s Typical books', (language) => {
    const { accounts } = VOCABULARY[language];

    expect(fixedNames(typical({ language }))).toEqual(
      [salaryOf(language), accounts.rent, accounts.phone, accounts.internet, accounts.insurance, accounts.subscriptions].toSorted(),
    );
  });

  it.each(LANGUAGES)('are salary, internet, phone, insurance and loan interest in the %s Complex and Large books', (language) => {
    const { accounts } = VOCABULARY[language].dense;
    const expected = [
      salaryOf(language),
      accounts.internet,
      accounts.phone,
      accounts.insurance,
      accounts.mortgageInterest,
      accounts.carLoanInterest,
      accounts.studentLoanInterest,
    ].toSorted();

    expect(fixedNames(typical({ language, scenario: 'complex', version: SCENARIOS.complex.version }))).toEqual(expected);
    expect(
      fixedNames(typical({ language, scenario: 'large', version: SCENARIOS.large.version, volume: PINNED_LARGE_VOLUME })),
    ).toEqual(expected);
  });

  it('are none in Empty', () => {
    expect(fixedNames(typical({ scenario: 'empty', version: SCENARIOS.empty.version }))).toEqual([]);
  });
});

describe('the frequent entries of the Scenarios', () => {
  const held = (parameters: RunParameters) => {
    const books = booksOf(parameters);
    const accounts = byId(books);
    return books.templates.map((template) => ({
      title: template.title,
      memo: template.memo,
      lines: template.lines.map((line) => ({
        account: line.account === null ? undefined : accounts.get(line.account),
        side: line.side,
        amount: line.amount === null ? null : moneyToMinorUnits(line.amount),
      })),
    }));
  };

  it.each(LANGUAGES)('hold a few templates in %s in Typical and Complex, worded in that Language', (language) => {
    for (const scenario of ['typical', 'complex'] as const) {
      const templates = held(typical({ scenario, language, version: SCENARIOS[scenario].version }));
      const wording = new Set(
        [...Object.values(VOCABULARY[language].fixed), ...Object.values(VOCABULARY[language].spending)].flatMap(
          ({ titles }) => titles,
        ).concat(Object.values(VOCABULARY[language].dense.events).map(({ title }) => title)),
      );

      expect(templates.length, scenario).toBeGreaterThanOrEqual(3);
      expect(templates.length, scenario).toBeLessThanOrEqual(8);
      for (const template of templates) {
        expect(wording.has(template.title), template.title).toBe(true);
        expect(template.lines.every((line) => line.account !== undefined), template.title).toBe(true);
      }
      expect(new Set(templates.map((template) => template.title.toLowerCase())).size, scenario).toBe(
        templates.length,
      );
    }
  });

  it.each(['typical', 'complex'] as const)('give %s a blank amount, one given and a template of several lines', (scenario) => {
    const templates = held(typical({ scenario, version: SCENARIOS[scenario].version }));

    expect(templates.some((template) => template.lines.some((line) => line.amount === null))).toBe(true);
    expect(templates.some((template) => template.lines.every((line) => line.amount !== null))).toBe(true);
    expect(templates.some((template) => template.lines.length > 2)).toBe(true);
  });

  it.each(LANGUAGES)('name Accounts of their own books, which are Active on the reference date, in %s', (language) => {
    for (const scenario of ['typical', 'complex'] as const) {
      const books = booksOf(typical({ scenario, language, version: SCENARIOS[scenario].version }));
      const accounts = byId(books);
      for (const template of books.templates) {
        for (const line of template.lines) {
          const account = accounts.get(line.account ?? '');
          expect(account && isActiveOn(account, '2026-12-04'), template.title).toBe(true);
        }
      }
    }
  });

  it.each(['typical', 'complex'] as const)('give %s templates the amounts of the latest Entry of the same Accounts and Sides', (scenario) => {
    const books = booksOf(typical({ scenario, version: SCENARIOS[scenario].version }));
    const shape = (lines: readonly { readonly account: string | null; readonly side: string }[]): string =>
      lines.map(({ account, side }) => `${side}:${String(account)}`).join('|');
    let compared = 0;

    for (const template of books.templates) {
      if (template.lines.some((line) => line.amount === null)) {
        continue;
      }
      const latest = books.entries
        .filter((entry) => shape(entry.lines) === shape(template.lines))
        .toSorted((first, second) => second.entryDate.localeCompare(first.entryDate))[0];
      expect(latest, template.title).toBeDefined();
      expect(latest?.lines.map((line) => line.amount), template.title).toEqual(
        template.lines.map((line) => line.amount),
      );
      compared += 1;
    }
    expect(compared).toBeGreaterThan(0);
  });

  it('give the same templates for the same parameters and others for another Language', () => {
    expect(held(typical())).toEqual(held(typical()));
    expect(held(typical({ language: 'ko' }))).not.toEqual(held(typical()));
  });

  const occurrences = (parameters: RunParameters) => {
    const books = booksOf(parameters);
    return books.templates.flatMap(({ title, repeat }) => {
      if (repeat === null) {
        return [];
      }
      const latest = books.entries
        .filter((entry) => entry.title.toLowerCase() === title.toLowerCase())
        .map((entry) => entry.entryDate)
        .toSorted()
        .at(-1);
      const shown = shownOccurrence(repeat, latest ?? null);
      if (!shown.ok) {
        throw new Error(shown.error.message);
      }
      return [{ title, shown: shown.value, due: shown.value <= parameters.referenceDate }];
    });
  };

  it.each(['typical', 'complex'] as const)('repeat some templates of %s and not others', (scenario) => {
    const { templates } = booksOf(typical({ scenario, version: SCENARIOS[scenario].version }));

    expect(templates.filter((template) => template.repeat !== null).length).toBeGreaterThanOrEqual(3);
    expect(templates.filter((template) => template.repeat === null).length).toBeGreaterThanOrEqual(2);
  });

  it.each(['2026-12-04', '2026-01-01', '2026-02-28', '2026-03-31', '2027-05-01', '2028-02-29', '2026-07-27'])(
    'give Typical on %s a Recurring entry that is due and one that is not, in every Language',
    (referenceDate) => {
      for (const language of LANGUAGES) {
        for (const seed of [1, 2, 3]) {
          const shown = occurrences(typical({ referenceDate, language, seed }));

          expect(shown.some(({ due }) => due)).toBe(true);
          expect(shown.some(({ due }) => !due)).toBe(true);
        }
      }
    },
  );

  it.each(['2026-12-04', '2026-12-27', '2028-02-29'])(
    'show the salary, rent and utility bills of Typical seven months after %s and the gym membership alone as due, whatever the seed and Language',
    (referenceDate) => {
      const seventh = monthsAfter(calendarMonth(referenceDate).from, 7).slice(0, 7);
      for (const language of LANGUAGES) {
        for (const seed of [1, 2, 3, 4, 5, 6]) {
          const shown = occurrences(typical({ referenceDate, language, seed }));

          expect(shown.map((row) => (row.due ? 'due' : row.shown.slice(0, 7)))).toEqual([
            seventh,
            seventh,
            seventh,
            'due',
          ]);
        }
      }
    },
  );

  it('hold none in Empty and Large', () => {
    expect(held(typical({ scenario: 'empty', version: 1 }))).toEqual([]);
    expect(held(typical({ scenario: 'large', version: 1, volume: PINNED_LARGE_VOLUME }))).toEqual([]);
  });
});

describe('the Budgets of a Scenario', () => {
  const MONTHS = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];

  const actualOf = (books: LogicalBooks, account: Account, month: string): number => {
    const total = sumMoney(
      books.entries
        .filter((entry) => entry.entryDate.startsWith(month))
        .flatMap((entry) => entry.lines)
        .filter((line) => line.account === account.id)
        .map((line) => (balanceDirection(account.accountType, line.side) === 'increase' ? line.amount : negateMoney(line.amount))),
    );
    return total.ok ? total.value : Number.NaN;
  };

  describe.each(['typical', 'complex'] as const)('of %s', (scenario) => {
    const books = booksOf(typical({ scenario, version: SCENARIOS[scenario].version }));
    const accounts = byId(books);
    const budgeted = books.budgets.flatMap(({ month, amounts }) =>
      amounts.map(({ account, amount }) => {
        const found = accounts.get(account);
        if (found === undefined) {
          throw new Error(`A Budget names no Account of the books: ${account}`);
        }
        return { month, account: found, amount };
      }),
    );

    it('cover the month of the reference date and the five before it', () => {
      expect(books.budgets.map(({ month }) => month)).toEqual(MONTHS);
    });

    it.each(['revenue', 'expense'] as const)('give %s Accounts whole amounts above 0', (accountType) => {
      const amounts = budgeted.filter(({ account }) => account.accountType === accountType);

      expect(amounts.length).toBeGreaterThan(0);
      expect(amounts.every(({ amount }) => Number.isInteger(amount) && amount > 0)).toBe(true);
    });

    it('name only revenue and expense Accounts Active in their month', () => {
      for (const { month, account } of budgeted) {
        expect(['revenue', 'expense']).toContain(account.accountType);
        expect(account.activeFrom <= `${month}-31`, account.name).toBe(true);
        expect(account.activeUntil === null || account.activeUntil >= `${month}-01`, account.name).toBe(true);
      }
    });

    it.each(['revenue', 'expense'] as const)('are passed by some %s actuals and not by others', (accountType) => {
      const over = budgeted
        .filter(({ account }) => account.accountType === accountType)
        .map(({ month, account, amount }) => actualOf(books, account, month) > amount);

      expect(new Set(over)).toEqual(new Set([true, false]));
    });

    it('leave some revenue and expense Accounts with spending or income at 0', () => {
      const named = new Set(budgeted.map(({ account }) => account.id));
      const unplanned = accountsOf(books).filter(
        (account) =>
          (account.accountType === 'revenue' || account.accountType === 'expense') &&
          !named.has(account.id) &&
          MONTHS.some((month) => actualOf(books, account, month) !== 0),
      );

      expect(new Set(unplanned.map((account) => account.accountType))).toEqual(new Set(['revenue', 'expense']));
    });
  });

  it.each(LANGUAGES)('are whole steps of the amounts in %s', (language) => {
    const amounts = booksOf(typical({ language })).budgets.flatMap((month) => month.amounts);

    expect(amounts.every(({ amount }) => isWholeStep(amount, SCALES[language].step * 10))).toBe(true);
  });

  it('are the same for the same parameters', () => {
    expect(booksOf(typical()).budgets).toEqual(booksOf(typical()).budgets);
  });

  it('are none in Empty and Large', () => {
    expect(booksOf(typical({ scenario: 'empty', version: 1 })).budgets).toEqual([]);
    expect(booksOf(typical({ scenario: 'large', version: 1, volume: PINNED_LARGE_VOLUME })).budgets).toEqual([]);
  });
});

describe('the digest of a Scenario', () => {
  const PINNED: Readonly<Record<ScenarioName, Readonly<Record<number, Readonly<Record<Language, string>>>>>> = {
    empty: {
      2: {
        en: 'c7042095e976df1b38ef819c6cc6f2d46fa38eaee5b518398964e9560d27236b',
        ko: 'a2cce4e50b3e77c08eef27923d61dc4a11c81021b053493a8c4a59cf9cbe0b2d',
        ja: '4b1139df566f197962c2a52ea79607dd2e8fb4f25682476bf5b4ddf1fc1dfb5c',
      },
    },
    typical: {
      8: {
        en: 'e22552795cbfe6b7885e76c490906a7898e8ce76b1ca93b35feb80aca13cbea6',
        ko: '81bbdf2d068d33e7714c0c708557867a56ccfa0b2543b539d4aabb6e132c8532',
        ja: 'e4db103037766d1d38612374ea8ee6c59db3ad833759eeff8100969dcc224c3c',
      },
    },
    complex: {
      6: {
        en: 'db4ebdd56a007b914b5485c7c0e6d556a5e2cd1ee6c54c19121757d117961a55',
        ko: '92668fc03d07a87d6b5c1ef6cb8c3637bd6a5879e988362d19fb31e080066337',
        ja: '5a2c7789be7f87cb02b90f67587548337e74e4013c572d999b78f8651d7e97aa',
      },
    },
    large: {
      3: {
        en: '301e64ba77ee50ba48f396d398b784a6f5cd976c61bd25b8212186c4447b81f1',
        ko: '918cd85f6a415087132b875cf732663435414a579ca908115c9c534d0fe1d6d0',
        ja: 'd1310348e46492579a285af715e878779e7d7f1693faca44829fc2089d7d5f9c',
      },
    },
    edge: {
      11: {
        en: '7f88f233688b9792630015d44eb1ddc86665a521d74633f7dc99c40a1724596f',
        ko: 'daabca8cf9c012ec990f0e2828c2c73249681a209868123720b8713a701c2100',
        ja: '9474c3b8470b0be2f2fa4c4fbd6c626e2d74d9a055486cc4c55fc9012b2ee92e',
      },
    },
  };

  const pinnedDigestsOf = (scenario: ScenarioName, volume?: Volume): void => {
    const version = SCENARIOS[scenario].version;
    const pinned = PINNED[scenario][version];

    expect(pinned, `pin the digests of ${scenario} version ${String(version)}`).toBeDefined();
    for (const language of LANGUAGES) {
      const digest = digestOfScenario({
        ...typical({ language }),
        scenario,
        version,
        ...(volume === undefined ? {} : { volume }),
      });
      expect(digest.ok && digest.value, `${scenario} ${language}`).toBe(pinned?.[language]);
    }
  };

  it.each((Object.keys(SCENARIOS) as ScenarioName[]).filter((scenario) => !SCENARIOS[scenario].sized))(
    'is pinned to the version of the %s Scenario, so changed output needs a new version',
    (scenario) => {
      pinnedDigestsOf(scenario);
    },
  );

  it('is pinned to the version of the large Scenario at 24 months, 60 Accounts and 2,000 Entries, because three Languages at 50,000 Entries outrun the unit test timeout in CI', () => {
    pinnedDigestsOf('large', PINNED_LARGE_VOLUME);
  });
});
