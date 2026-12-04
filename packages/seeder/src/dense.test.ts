import { describe, expect, it } from 'vitest';
import { type Language } from '@repo/contracts';
import { isActiveOn, NAME_MAX_LENGTH, type Account } from '@repo/core/accounts';
import { MEMO_MAX_LENGTH, TITLE_MAX_LENGTH, type Entry } from '@repo/core/entries';
import { type LogicalBooks } from './books';
import { checkVolume, COMPLEX_VOLUME, ILLUSTRATIVE_VOLUME, MOST_FIXED_ENTRIES_PER_MONTH } from './dense';
import { digestOf, generateBooks } from './generate';
import { SCENARIOS, type RunParameters, type Volume } from './scenario';
import { VOCABULARY } from './vocabulary';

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

const monthsBetween = (from: string, to: string): number =>
  (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) + 1;

const SMALL: Volume = { months: 24, accounts: 50, entries: 1500 };

describe.each([
  ['Complex', complex(), COMPLEX_VOLUME],
  ['Large', large(SMALL), SMALL],
] as const)('the %s books', (_name, parameters, volume) => {
  const books = booksOf(parameters);
  const accounts = new Map(accountsOf(books).map((account) => [account.id, account]));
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

  it('holds the months, Accounts and Entries asked for', () => {
    expect(accountsOf(books)).toHaveLength(volume.accounts);
    expect(books.entries).toHaveLength(volume.entries);
    const last = books.entries.at(-1)?.entryDate ?? '';
    expect(monthsBetween(books.startsOn, last)).toBe(volume.months);
    expect(last <= '2026-12-04').toBe(true);
    expect(books.entries[0]?.entryDate).toBe(books.startsOn);
  });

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

  it('enters every Entry on its own day', () => {
    for (const entry of books.entries) {
      expect(entry.enteredAt.toISOString().slice(0, 10)).toBe(entry.entryDate);
    }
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
    for (const account of [...late, ...closed]) {
      expect(books.entries.some((entry) => entry.lines.some((line) => line.account === account.id))).toBe(true);
    }
  });

  it('keeps Investments, property and loans as ordinary Accounts of their own types', () => {
    const typeOf = (name: string): string => named(name).accountType;

    expect(typeOf('Brokerage account')).toBe('asset');
    expect(typeOf('Home')).toBe('asset');
    expect(typeOf('Mortgage')).toBe('liability');
    expect(typeOf('Unrealized gain or loss')).toBe('revenue');
  });

  it('posts valuation adjustments against the unrealized gain or loss Account, as gains and as losses', () => {
    const unrealized = named('Unrealized gain or loss');
    const investments = ['Brokerage account', 'Index funds', 'Retirement account'].map((name) => named(name).id);
    const adjustments = books.entries.filter((entry) =>
      entry.lines.some((line) => line.account === unrealized.id),
    );

    expect(adjustments.length).toBeGreaterThan(volume.months);
    expect(adjustments.every((entry) => entry.lines.length === 2)).toBe(true);
    expect(touching(unrealized, 'credit').length).toBeGreaterThan(10);
    expect(touching(unrealized, 'debit').length).toBeGreaterThan(10);
    expect(
      adjustments.some((entry) => entry.lines.some((line) => investments.includes(line.account))),
    ).toBe(true);
    expect(adjustments.some((entry) => entry.lines.some((line) => line.account === named('Home').id))).toBe(
      true,
    );
  });

  it('repays loans in Entries of several lines that split principal and interest', () => {
    const bank = named('Bank deposits');
    for (const [loan, interest] of [
      ['Mortgage', 'Mortgage interest'],
      ['Student loan', 'Student loan interest'],
      ['Car loan', 'Car loan interest'],
    ] as const) {
      const repayments = touching(named(loan), 'debit');

      expect(repayments.length, loan).toBeGreaterThan(volume.months / 2);
      for (const entry of repayments) {
        const side = (account: Account, which: 'debit' | 'credit'): number =>
          entry.lines
            .filter((line) => line.account === account.id && line.side === which)
            .reduce((total, line) => total + line.amount, 0);
        expect(entry.lines.length, loan).toBeGreaterThanOrEqual(2);
        expect(side(named(interest), 'debit'), loan).toBeGreaterThan(0);
        expect(side(named(loan), 'debit'), loan).toBeGreaterThan(0);
        expect(side(bank, 'credit'), loan).toBe(side(named(loan), 'debit') + side(named(interest), 'debit'));
      }
    }
  });

  it('never repays a loan below zero, and never lets one be owed in the other direction', () => {
    const loans = ['Mortgage', 'Student loan', 'Car loan'].map((name) => named(name).id);
    const owed = new Map<string, number>();
    for (const entry of books.entries) {
      for (const line of entry.lines.filter((each) => loans.includes(each.account))) {
        owed.set(line.account, (owed.get(line.account) ?? 0) + (line.side === 'credit' ? line.amount : 0 - line.amount));
        expect(owed.get(line.account)).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('never lets an asset Account go below zero at the end of a day', () => {
    const running = new Map<Account['id'], number>();
    books.entries.forEach((entry, index) => {
      for (const line of entry.lines) {
        running.set(line.account, (running.get(line.account) ?? 0) + (line.side === 'debit' ? line.amount : 0 - line.amount));
      }
      if (books.entries[index + 1]?.entryDate !== entry.entryDate) {
        for (const [id, balance] of running) {
          if (accounts.get(id)?.accountType === 'asset') {
            expect(balance, `${accounts.get(id)?.name ?? id} on ${entry.entryDate}`).toBeGreaterThanOrEqual(0);
          }
        }
      }
    });
  });

  it('spends on Accounts of every kind, and pays salary every month', () => {
    expect(touching(named('Salary'), 'credit').length).toBeGreaterThanOrEqual(volume.months - 1);
    expect(
      new Set(
        books.entries.flatMap((entry) =>
          entry.lines.filter((line) => line.side === 'debit').map((line) => accounts.get(line.account)?.name),
        ),
      ).size,
    ).toBeGreaterThan(volume.accounts / 2);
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

    expect(korean.entries.every((entry) => entry.lines.every((line) => line.amount % 100 === 0))).toBe(true);
    expect(japanese.entries.every((entry) => entry.lines.every((line) => line.amount % 10 === 0))).toBe(true);
  });
});

describe('the Large books', () => {
  it('hold exactly the months, Accounts and Entries asked for at the illustrative volume', () => {
    const books = booksOf(large(ILLUSTRATIVE_VOLUME));

    expect(ILLUSTRATIVE_VOLUME).toEqual({ months: 120, accounts: 200, entries: 50000 });
    expect(accountsOf(books)).toHaveLength(200);
    expect(books.entries).toHaveLength(50000);
    expect(monthsBetween(books.startsOn, books.entries.at(-1)?.entryDate ?? '')).toBe(120);
  }, 60000);

  it('follow the volume given, whatever it is', () => {
    const books = booksOf(large({ months: 30, accounts: 90, entries: 2345 }, { seed: 3, language: 'ja' }));

    expect(accountsOf(books)).toHaveLength(90);
    expect(books.entries).toHaveLength(2345);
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

describe('checkVolume', () => {
  const FEWEST_ENTRIES = MOST_FIXED_ENTRIES_PER_MONTH * 24;

  it('accepts the smallest and the largest volumes', () => {
    expect(checkVolume({ months: 12, accounts: 42, entries: 288 }).ok).toBe(true);
    expect(checkVolume({ months: 600, accounts: 2000, entries: 1_000_000 }).ok).toBe(true);
  });

  it.each([
    ['too few months', { months: 11, accounts: 60, entries: 5000 }],
    ['too many months', { months: 601, accounts: 60, entries: 50000 }],
    ['a fractional number of months', { months: 24.5, accounts: 60, entries: 5000 }],
    ['too few Accounts', { months: 24, accounts: 41, entries: 5000 }],
    ['too many Accounts', { months: 24, accounts: 2001, entries: 5000 }],
    ['too few Entries for the months', { months: 24, accounts: 60, entries: FEWEST_ENTRIES - 1 }],
    ['too many Entries', { months: 600, accounts: 60, entries: 1_000_001 }],
    ['Entries that are not a number', { months: 24, accounts: 60, entries: Number.NaN }],
  ])('refuses %s, and says what it takes', (_name, volume) => {
    const checked = checkVolume(volume);

    expect(checked.ok).toBe(false);
    expect(!checked.ok && checked.error.code).toBe('INVALID_INPUT');
    expect(!checked.ok && checked.error.message).toMatch(/is a whole number from/);
  });

  it('keeps the fewest Entries to a handful of fixed ones for each month', () => {
    const generated = generateBooks(large({ months: 24, accounts: 60, entries: FEWEST_ENTRIES }));

    expect(generated.ok && generated.value.entries).toHaveLength(FEWEST_ENTRIES);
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
