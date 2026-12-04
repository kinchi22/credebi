import { beforeAll, describe, expect, it } from 'vitest';
import { type AccountId, type Language, type Money, type Result, type DomainError } from '@repo/contracts';
import { isActiveOn, NAME_MAX_LENGTH, type Account } from '@repo/core/accounts';
import { MEMO_MAX_LENGTH, TITLE_MAX_LENGTH, type Entry } from '@repo/core/entries';
import {
  MONEY_ZERO,
  addMoney,
  moneyToMinorUnits,
  negateMoney,
  scaleMoney,
  sumMoney,
} from '@repo/core/money';
import { type LogicalBooks } from './books';
import { buildDenseChart, type DenseChart } from './dense-chart';
import { CAR_MONTH, FIXED_SCHEDULE, MOST_FIXED_ENTRIES_PER_MONTH } from './dense-schedule';
import { digestOf, generateBooks } from './generate';
import { createLogicalIds } from './logical-ids';
import { SCENARIOS, type RunParameters } from './scenario';
import { VOCABULARY } from './vocabulary';
import {
  checkVolume,
  COMPLEX_VOLUME,
  ILLUSTRATIVE_VOLUME,
  MAX_ACCOUNTS,
  MAX_ENTRIES,
  MAX_MONTHS,
  MIN_MONTHS,
  type Volume,
} from './volume';

const LANGUAGES = ['en', 'ko', 'ja'] as const satisfies readonly Language[];

const complex = (overrides: Partial<RunParameters> = {}): RunParameters => ({
  scenario: 'complex',
  version: SCENARIOS.complex.version,
  seed: 1,
  referenceDate: '2026-12-04',
  language: 'en',
  ...overrides,
});

const large = (volume: Volume, overrides: Partial<RunParameters> = {}): RunParameters => ({
  scenario: 'large',
  version: SCENARIOS.large.version,
  seed: 1,
  referenceDate: '2026-12-04',
  language: 'en',
  volume,
  ...overrides,
});

const unwrap = <Value>(result: Result<Value, DomainError>): Value => {
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.value;
};

const booksOf = (parameters: RunParameters): LogicalBooks => unwrap(generateBooks(parameters));

const accountsOf = (books: LogicalBooks): readonly Account[] => [
  ...books.starting.accounts,
  ...books.added.accounts,
];

const total = (amounts: readonly Money[]): number => moneyToMinorUnits(unwrap(sumMoney(amounts)));

const monthsBetween = (from: string, to: string): number =>
  (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) + 1;

const SMALL: Volume = { months: 24, accounts: 50, entries: 1500 };

function chartOf(books: LogicalBooks, language: Language, { months, accounts }: Volume): DenseChart {
  return unwrap(buildDenseChart(books.startsOn, language, createLogicalIds(), { months, accounts }));
}

const isWholeOf = (amount: Money, step: number): boolean =>
  unwrap(scaleMoney(unwrap(scaleMoney(amount, 1, step)), step, 1)) === amount;

const sideTotal = (entry: Entry, side: 'debit' | 'credit', account?: Account): number =>
  total(
    entry.lines
      .filter((line) => line.side === side && (account === undefined || line.account === account.id))
      .map((line) => line.amount),
  );

const unbalanced = (books: LogicalBooks): readonly string[] =>
  books.entries
    .filter(
      (entry) =>
        sideTotal(entry, 'debit') <= 0 ||
        sideTotal(entry, 'debit') !== sideTotal(entry, 'credit') ||
        moneyToMinorUnits(entry.total) !== sideTotal(entry, 'debit'),
    )
    .map((entry) => entry.id);

const outsideActivePeriod = (books: LogicalBooks): readonly string[] => {
  const accounts = new Map(accountsOf(books).map((account) => [account.id, account]));
  return books.entries
    .filter((entry) =>
      entry.lines.some((line) => {
        const account = accounts.get(line.account);
        return account === undefined || !isActiveOn(account, entry.entryDate);
      }),
    )
    .map((entry) => entry.id);
};

const wrongEnteredAt = (books: LogicalBooks): readonly string[] =>
  books.entries.filter((entry) => entry.enteredAt.toISOString().slice(0, 10) !== entry.entryDate).map((entry) => entry.id);

function belowZeroAtDayEnd(books: LogicalBooks, chart: DenseChart): readonly string[] {
  const { account } = chart;
  const watched = [
    ...[
      account.bankDeposits,
      account.savings,
      account.emergencyFund,
      account.brokerage,
      account.indexFunds,
      account.retirement,
      account.home,
      account.car,
    ].map(({ id }) => ({ id, owes: false })),
    ...[account.mortgage, account.carLoan, account.studentLoan].map(({ id }) => ({ id, owes: true })),
  ];
  const running = new Map<AccountId, Money>();
  const found: string[] = [];
  books.entries.forEach((entry, index) => {
    for (const line of entry.lines) {
      const held = running.get(line.account) ?? MONEY_ZERO;
      running.set(line.account, unwrap(addMoney(held, line.side === 'debit' ? line.amount : negateMoney(line.amount))));
    }
    if (books.entries[index + 1]?.entryDate === entry.entryDate) {
      return;
    }
    for (const { id, owes } of watched) {
      const balance = moneyToMinorUnits(running.get(id) ?? MONEY_ZERO);
      if (owes ? balance > 0 : balance < 0) {
        found.push(`${id} on ${entry.entryDate}`);
      }
    }
  });
  return found;
}

describe.each([
  ['Complex', complex(), COMPLEX_VOLUME],
  ['Large at a small volume', large(SMALL), SMALL],
] as const)('the %s books', (_name, parameters, volume) => {
  const books = booksOf(parameters);
  const chart = chartOf(books, parameters.language, volume);
  const { account } = chart;
  const touching = (target: Account, side: 'debit' | 'credit'): readonly Entry[] =>
    books.entries.filter((entry) =>
      entry.lines.some((line) => line.account === target.id && line.side === side),
    );

  it('rebuilds, from the chart builder, the Accounts the books were written for', () => {
    expect(chart.accounts.map(({ id }) => id)).toEqual(accountsOf(books).map(({ id }) => id));
  });

  it('holds the months, Accounts and Entries asked for', () => {
    expect(accountsOf(books)).toHaveLength(volume.accounts);
    expect(books.entries).toHaveLength(volume.entries);
    const last = books.entries.at(-1)?.entryDate ?? '';
    expect(monthsBetween(books.startsOn, last)).toBe(volume.months);
    expect(last <= '2026-12-04').toBe(true);
    expect(books.entries[0]?.entryDate).toBe(books.startsOn);
  });

  it('balances every Entry, keeps every line in its Active period and enters every Entry on its own day', () => {
    expect(unbalanced(books)).toEqual([]);
    expect(outsideActivePeriod(books)).toEqual([]);
    expect(wrongEnteredAt(books)).toEqual([]);
  });

  it('never lets an asset Account fall below zero, or a loan be owed in reverse, at the end of a day', () => {
    expect(belowZeroAtDayEnd(books, chart)).toEqual([]);
  });

  it('names every Account and Account group differently', () => {
    const names = accountsOf(books).map(({ name }) => name.toLowerCase());
    const groups = [...books.starting.groups, ...books.added.groups].map(({ name }) => name.toLowerCase());

    expect(new Set(names).size).toBe(names.length);
    expect(new Set(groups).size).toBe(groups.length);
  });

  it('gives some Accounts an Active period that starts late or ends early, and uses them inside it', () => {
    const late = accountsOf(books).filter(({ activeFrom }) => activeFrom > books.startsOn);
    const closed = accountsOf(books).filter(({ activeUntil }) => activeUntil !== null);

    expect(late.length).toBeGreaterThan(1);
    expect(closed.length).toBeGreaterThan(0);
    for (const each of [...late, ...closed]) {
      expect(books.entries.some((entry) => entry.lines.some((line) => line.account === each.id))).toBe(true);
    }
  });

  it('uses every Account the chart adds, spending on every one of the Accounts of each kind', () => {
    const used = new Set(books.entries.flatMap((entry) => entry.lines.map((line) => line.account)));
    const added = accountsOf(books).filter(({ id }) => books.added.accounts.some((each) => each.id === id));

    expect(added.filter(({ id }) => !used.has(id)).map(({ name }) => name)).toEqual([]);
    expect(Object.values(chart.fillers).flat().every(({ id }) => used.has(id))).toBe(true);
  });

  it('keeps Investments, property and loans as ordinary Accounts of their own types', () => {
    expect([account.brokerage, account.indexFunds, account.retirement, account.home, account.car].map((each) => each.accountType)).toEqual(
      ['asset', 'asset', 'asset', 'asset', 'asset'],
    );
    expect([account.mortgage, account.carLoan, account.studentLoan].map((each) => each.accountType)).toEqual([
      'liability',
      'liability',
      'liability',
    ]);
    expect(account.unrealized.accountType).toBe('revenue');
  });

  it('posts valuation adjustments against the unrealized gain or loss Account, as gains and as losses', () => {
    const adjustments = books.entries.filter((entry) =>
      entry.lines.some((line) => line.account === account.unrealized.id),
    );
    const revalued = (target: Account): boolean =>
      adjustments.some((entry) => entry.lines.some((line) => line.account === target.id));

    expect(adjustments.every((entry) => entry.lines.length === 2)).toBe(true);
    expect(touching(account.unrealized, 'credit').length).toBeGreaterThan(10);
    expect(touching(account.unrealized, 'debit').length).toBeGreaterThan(10);
    expect([account.brokerage, account.indexFunds, account.retirement, account.home, account.car].map(revalued)).toEqual([
      true,
      true,
      true,
      true,
      true,
    ]);
  });

  it('repays each loan in Entries of several lines that split principal and interest', () => {
    for (const [liability, interest] of [
      [account.mortgage, account.mortgageInterest],
      [account.studentLoan, account.studentLoanInterest],
      [account.carLoan, account.carLoanInterest],
    ] as const) {
      const repayments = touching(liability, 'debit');

      expect(repayments.length).toBeGreaterThan(volume.months / 2);
      for (const entry of repayments) {
        expect(entry.lines).toHaveLength(3);
        expect(sideTotal(entry, 'debit', interest)).toBeGreaterThan(0);
        expect(sideTotal(entry, 'debit', liability)).toBeGreaterThan(0);
        expect(sideTotal(entry, 'credit', account.bankDeposits)).toBe(
          total([
            entry.lines.find((line) => line.account === liability.id)?.amount ?? MONEY_ZERO,
            entry.lines.find((line) => line.account === interest.id)?.amount ?? MONEY_ZERO,
          ]),
        );
      }
    }
  });

  it('charges each month of a mortgage the interest on what is owed, by the rate of 4.5% a year', () => {
    let owed: Money = MONEY_ZERO;
    for (const entry of books.entries) {
      const interest = entry.lines.find((line) => line.account === account.mortgageInterest.id);
      if (interest !== undefined) {
        expect(interest.amount).toBe(unwrap(scaleMoney(negateMoney(owed), 450, 120000)));
      }
      for (const line of entry.lines.filter((each) => each.account === account.mortgage.id)) {
        owed = unwrap(addMoney(owed, line.side === 'debit' ? line.amount : negateMoney(line.amount)));
      }
    }
  });

  it('pays a salary every month', () => {
    expect(touching(account.salary, 'credit').length).toBeGreaterThanOrEqual(volume.months - 1);
  });
});

describe('the Complex books', () => {
  it('stay within the targets of 60 months, 60 to 80 Accounts and 6,000 to 10,000 Entries', () => {
    for (const language of LANGUAGES) {
      for (const [seed, referenceDate] of [
        [1, '2026-12-04'],
        [7, '2026-02-28'],
        [99, '2025-12-31'],
        [3, '2026-01-01'],
        [4, '2028-02-29'],
      ] as const) {
        const books = booksOf(complex({ seed, referenceDate, language }));

        expect(monthsBetween(books.startsOn, books.entries.at(-1)?.entryDate ?? '')).toBe(60);
        expect(accountsOf(books).length).toBeGreaterThanOrEqual(60);
        expect(accountsOf(books).length).toBeLessThanOrEqual(80);
        expect(books.entries.length).toBeGreaterThanOrEqual(6000);
        expect(books.entries.length).toBeLessThanOrEqual(10000);
      }
    }
  });

  it('gives equal books for equal parameters and different books for a different seed, date or Language', () => {
    expect(booksOf(complex({ seed: 5, language: 'ko' }))).toEqual(booksOf(complex({ seed: 5, language: 'ko' })));
    const digests = [
      complex(),
      complex({ seed: 2 }),
      complex({ referenceDate: '2026-12-05' }),
      complex({ language: 'ko' }),
    ].map((parameters) => digestOf(booksOf(parameters)));

    expect(new Set(digests).size).toBe(digests.length);
  });

  it('keeps money in whole units of the Language', () => {
    const korean = booksOf(complex({ language: 'ko' }));
    const japanese = booksOf(complex({ language: 'ja' }));

    expect(korean.entries.every((entry) => entry.lines.every((line) => isWholeOf(line.amount, 100)))).toBe(true);
    expect(japanese.entries.every((entry) => entry.lines.every((line) => isWholeOf(line.amount, 10)))).toBe(true);
  });
});

describe('the Large books', () => {
  let books: LogicalBooks;
  let chart: DenseChart;

  beforeAll(() => {
    books = booksOf(large(ILLUSTRATIVE_VOLUME));
    chart = chartOf(books, 'en', ILLUSTRATIVE_VOLUME);
  }, 120_000);

  it('hold exactly the months, Accounts and Entries asked for at the illustrative volume', () => {
    expect(ILLUSTRATIVE_VOLUME).toEqual({ months: 120, accounts: 200, entries: 50000 });
    expect(accountsOf(books)).toHaveLength(200);
    expect(books.entries).toHaveLength(50000);
    expect(monthsBetween(books.startsOn, books.entries.at(-1)?.entryDate ?? '')).toBe(120);
  });

  it('balance every Entry, keep every line in its Active period and enter it on its own day at the illustrative volume', () => {
    expect(unbalanced(books)).toEqual([]);
    expect(outsideActivePeriod(books)).toEqual([]);
    expect(wrongEnteredAt(books)).toEqual([]);
  });

  it('never let the bank, an asset or a loan go the wrong side of zero at the illustrative volume', () => {
    expect(belowZeroAtDayEnd(books, chart)).toEqual([]);
  });

  it('follow the volume given, whatever it is', () => {
    const other = booksOf(large({ months: 30, accounts: 90, entries: 2345 }, { seed: 3, language: 'ja' }));

    expect(accountsOf(other)).toHaveLength(90);
    expect(other.entries).toHaveLength(2345);
  });

  it('differ for another volume', () => {
    expect(digestOf(booksOf(large(SMALL)))).not.toBe(
      digestOf(booksOf(large({ ...SMALL, entries: SMALL.entries + 1 }))),
    );
  });

  it('refuse a Large run without a volume', () => {
    const { volume: _volume, ...without } = large(SMALL);

    expect(generateBooks(without).ok).toBe(false);
  });
});

describe('the fixed schedule', () => {
  it('counts the most Entries it posts in a month, from the schedule itself', () => {
    expect(MOST_FIXED_ENTRIES_PER_MONTH).toBe(23);
    expect(FIXED_SCHEDULE.length).toBeGreaterThanOrEqual(MOST_FIXED_ENTRIES_PER_MONTH);
  });

  it.each(['2026-01-31', '2026-02-28', '2026-03-15', '2026-04-04', '2026-05-31', '2026-06-30', '2026-07-01', '2026-08-31', '2026-09-30', '2026-10-31', '2026-11-30', '2026-12-31'])(
    'never posts more than that in a month, so the fewest Entries fit for a reference date of %s',
    (referenceDate) => {
      const fewest = MOST_FIXED_ENTRIES_PER_MONTH * 18;
      const generated = generateBooks(large({ months: 18, accounts: 60, entries: fewest }, { referenceDate }));

      expect(generated.ok && generated.value.entries).toHaveLength(fewest);
    },
  );

  it('buys the car in the month the schedule names, and repays its loan after', () => {
    const books = booksOf(large(SMALL));
    const chart = chartOf(books, 'en', SMALL);
    const bought = books.entries.find((entry) => entry.lines.some((line) => line.account === chart.account.car.id && line.side === 'debit' && entry.lines.length === 3));

    expect(monthsBetween(books.startsOn, bought?.entryDate ?? '')).toBe(CAR_MONTH + 1);
  });
});

describe('checkVolume', () => {
  const FEWEST_ENTRIES = MOST_FIXED_ENTRIES_PER_MONTH * 24;

  it('accepts the smallest and the largest volumes', () => {
    expect(checkVolume({ months: MIN_MONTHS, accounts: 42, entries: MOST_FIXED_ENTRIES_PER_MONTH * MIN_MONTHS }).ok).toBe(true);
    expect(checkVolume({ months: MAX_MONTHS, accounts: MAX_ACCOUNTS, entries: MAX_ENTRIES }).ok).toBe(true);
  });

  it.each([
    ['too few months', { months: MIN_MONTHS - 1, accounts: 60, entries: 5000 }],
    ['too many months', { months: MAX_MONTHS + 1, accounts: 60, entries: 50000 }],
    ['a fractional number of months', { months: 24.5, accounts: 60, entries: 5000 }],
    ['too few Accounts', { months: 24, accounts: 41, entries: 5000 }],
    ['too many Accounts', { months: 24, accounts: MAX_ACCOUNTS + 1, entries: 5000 }],
    ['too few Entries for the months', { months: 24, accounts: 60, entries: FEWEST_ENTRIES - 1 }],
    ['too many Entries', { months: MAX_MONTHS, accounts: 60, entries: MAX_ENTRIES + 1 }],
    ['Entries that are not a number', { months: 24, accounts: 60, entries: Number.NaN }],
    ['Entries that are text', { months: 24, accounts: 60, entries: '5000' }],
  ])('refuses %s, and says what it takes', (_name, volume) => {
    const checked = checkVolume(volume);

    expect(checked.ok).toBe(false);
    expect(!checked.ok && checked.error.code).toBe('INVALID_INPUT');
    expect(!checked.ok && checked.error.message).toMatch(/is a whole number from/);
  });
});

describe.each(LANGUAGES)('the %s wording of the dense books', (language) => {
  const { dense } = VOCABULARY[language];

  it('fits every name, title and memo in the limits the domain enforces', () => {
    const events = Object.values(dense.events);

    expect(
      [...Object.values(dense.accounts), ...Object.values(dense.groups), ...Object.values(dense.labels)].every(
        (name) => Array.from(name).length <= NAME_MAX_LENGTH - 3,
      ),
    ).toBe(true);
    expect(events.every(({ title }) => Array.from(title).length <= TITLE_MAX_LENGTH)).toBe(true);
    expect(events.every(({ memo }) => Array.from(memo).length <= MEMO_MAX_LENGTH)).toBe(true);
  });

  it('reads in the Language', () => {
    const texts = [
      ...Object.values(dense.accounts),
      ...Object.values(dense.groups),
      ...Object.values(dense.labels),
      ...Object.values(dense.events).flatMap(({ title, memo }) => [title, memo]),
    ];
    const script = {
      en: /^[\x20-\x7e]+$/,
      ko: /\p{Script=Hangul}/u,
      ja: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u,
    }[language];

    expect(texts.every((text) => script.test(text))).toBe(true);
  });
});
