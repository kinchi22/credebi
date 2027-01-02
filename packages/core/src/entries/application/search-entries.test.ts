import { describe, expect, it } from 'vitest';
import {
  domainError,
  err,
  isErr,
  isOk,
  ok,
  type AccountId,
  type DomainError,
  type EntryId,
  type Money,
  type Result,
  type UserId,
} from '@repo/contracts';
import { inMemoryAccounts } from '../../accounts/application/in-memory-accounts';
import { accountNames, type Account } from '../../accounts/domain/account';
import { SIGNED_OUT } from '../../auth/domain/auth-context';
import { makeEntry, MEMO_MAX_LENGTH, TITLE_MAX_LENGTH, type Entry } from '../domain/entry';
import { makeReversal } from '../domain/reversal';
import { NO_CRITERIA, type SearchCriteria } from '../domain/search-criteria';
import { type EntryRepository } from '../ports/entry-repository';
import { inMemoryEntries } from './in-memory-entries';
import { createSearchEntries } from './search-entries';

const ADA = '01920000-0000-7000-8000-0000000000a1' as UserId;
const GRACE = '01920000-0000-7000-8000-0000000000a2' as UserId;

const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;
const PAYABLE = '01920000-0000-7000-8000-00000000c002' as AccountId;
const SALES = '01920000-0000-7000-8000-00000000c004' as AccountId;
const EXPENSES = '01920000-0000-7000-8000-00000000c005' as AccountId;
const GRACES_CASH = '01920000-0000-7000-8000-00000000d001' as AccountId;

const account = (id: AccountId, accountType: Account['accountType'], name: string): Account => ({
  id,
  accountType,
  groupId: null,
  name,
  description: null,
  position: 0,
  activeFrom: '2026-01-01',
  activeUntil: null,
  fixed: false,
});

const ADAS_CHART = [
  account(CASH, 'asset', 'Cash'),
  account(PAYABLE, 'liability', 'Accounts payable'),
  account(SALES, 'revenue', 'Sales'),
  account(EXPENSES, 'expense', 'Expenses'),
];

const { accounts, hold } = inMemoryAccounts();
hold(ADA, ADAS_CHART);
hold(GRACE, [account(GRACES_CASH, 'asset', 'Cash')]);

const made = makeEntry(
  {
    entryDate: '2026-09-15',
    title: 'Stationers',
    memo: 'Office supplies',
    lines: [
      { account: EXPENSES, side: 'debit', amount: 12500 as Money },
      { account: CASH, side: 'credit', amount: 12500 as Money },
    ],
  },
  {
    id: '01920000-0000-7000-8000-000000000001' as EntryId,
    createdAt: new Date('2026-09-15T00:30:00.000Z'),
    enteredAt: new Date('2026-09-15T00:30:00.000Z'),
  },
  accountNames(ADAS_CHART),
);

const holding = (
  searched: (
    userId: UserId,
    criteria: SearchCriteria,
  ) => Promise<Result<readonly Entry[], DomainError>>,
): EntryRepository => ({
  save: () => Promise.resolve(ok(undefined)),
  saveReversal: () => Promise.resolve(ok(undefined)),
  find: () => Promise.resolve(err(domainError('NOT_FOUND', 'Not read here.'))),
  findMany: () => Promise.resolve(err(domainError('NOT_FOUND', 'Not read here.'))),
  saveCorrections: () => Promise.resolve(ok(undefined)),
  search: async (userId, criteria) => {
    const read = await searched(userId, criteria);
    return read.ok ? ok({ entries: read.value, more: false }) : read;
  },
  countMatches: () => Promise.resolve(ok(0)),
  entryLog: () => Promise.resolve(err(domainError('NOT_FOUND', 'Not read here.'))),
  accountTotals: () => Promise.resolve(err(domainError('NOT_FOUND', 'Not read here.'))),
  dailyAccountTotals: () => Promise.resolve(err(domainError('NOT_FOUND', 'Not read here.'))),
  monthlyAccountTotals: () => Promise.resolve(err(domainError('NOT_FOUND', 'Not read here.'))),
  monthlyAccountTotalsWithin: () => Promise.resolve(err(domainError('NOT_FOUND', 'Not read here.'))),
  titledEntries: () => Promise.resolve(err(domainError('NOT_FOUND', 'Not read here.'))),
});

const holdingMatching = (held: readonly Entry[]): EntryRepository =>
  holding((_userId, criteria) =>
    Promise.resolve(
      ok(
        held.filter(
          (entry) =>
            (criteria.from === undefined || entry.entryDate >= criteria.from) &&
            (criteria.to === undefined || entry.entryDate <= criteria.to) &&
            (criteria.account === undefined ||
              entry.lines.some((line) => line.account === criteria.account)) &&
            (criteria.title === undefined ||
              entry.title.toLowerCase() === criteria.title.toLowerCase()) &&
            (criteria.memo === undefined ||
              entry.memo.toLowerCase().includes(criteria.memo.toLowerCase())),
        ),
      ),
    ),
  );

describe('createSearchEntries', () => {
  it('answers with what the repository holds, in the order it holds it', async () => {
    expect(isOk(made)).toBe(true);
    if (!isOk(made)) return;
    const later: Entry = { ...made.value, entryDate: '2026-09-16' };
    const searchEntries = createSearchEntries({
      entries: holding(() => Promise.resolve(ok([later, made.value]))),
      accounts,
    });

    const found = await searchEntries({ userId: ADA }, NO_CRITERIA);

    expect(isOk(found)).toBe(true);
    if (!isOk(found)) return;
    expect(found.value).toEqual([later, made.value]);
  });

  describe('under a limit, against the in-memory entries', () => {
    const idOf = (index: number): EntryId =>
      `01920000-0000-7000-8000-0000000001${String(index).padStart(2, '0')}` as EntryId;

    const held = async (drafts: readonly Partial<Entry>[]) => {
      expect(isOk(made)).toBe(true);
      if (!isOk(made)) throw new Error('setup');
      const memory = inMemoryEntries();
      for (const [index, draft] of drafts.entries()) {
        await memory.entries.save(ADA, { ...made.value, id: idOf(index), ...draft });
      }
      return { memory, searchEntries: createSearchEntries({ entries: memory.entries, accounts }) };
    };

    const idsOf = (found: Awaited<ReturnType<ReturnType<typeof createSearchEntries>>>): EntryId[] =>
      isOk(found) ? found.value.map((entry) => entry.id) : [];

    it('asks the repository for no more than the limit', async () => {
      expect(isOk(made)).toBe(true);
      if (!isOk(made)) return;
      const held = [made.value, { ...made.value, id: idOf(1) }, { ...made.value, id: idOf(2) }];
      const searchEntries = createSearchEntries({
        entries: {
          ...holding(() => Promise.resolve(ok(held))),
          search: (_userId, _criteria, window) =>
            Promise.resolve(ok({ entries: held.slice(0, window?.count), more: false })),
        },
        accounts,
      });

      const limited = await searchEntries({ userId: ADA }, NO_CRITERIA, 2);
      const unlimited = await searchEntries({ userId: ADA }, NO_CRITERIA);

      expect(isOk(limited) && limited.value).toHaveLength(2);
      expect(isOk(unlimited) && unlimited.value).toHaveLength(3);
    });

    it('answers the latest Entries by calendar day, then created time, then id, each whole', async () => {
      const { searchEntries } = await held([
        { entryDate: '2026-09-01' },
        { entryDate: '2026-09-03', createdAt: new Date('2026-09-03T01:00:00Z') },
        { entryDate: '2026-09-03', createdAt: new Date('2026-09-03T02:00:00Z') },
        { entryDate: '2026-09-03', createdAt: new Date('2026-09-03T02:00:00Z') },
        { entryDate: '2026-09-02' },
      ]);

      const limited = await searchEntries({ userId: ADA }, NO_CRITERIA, 3);
      const unlimited = await searchEntries({ userId: ADA }, NO_CRITERIA);

      expect(idsOf(limited)).toEqual([idOf(3), idOf(2), idOf(1)]);
      expect(isOk(limited) && limited.value.every((entry) => entry.lines.length === 2)).toBe(true);
      expect(idsOf(unlimited)).toEqual([idOf(3), idOf(2), idOf(1), idOf(4), idOf(0)]);
    });

    it('applies a Search criterion before the limit', async () => {
      const { searchEntries } = await held([
        { entryDate: '2026-09-01', memo: 'Rent' },
        { entryDate: '2026-09-02', memo: 'Lunch' },
        { entryDate: '2026-09-03', memo: 'Rent' },
        { entryDate: '2026-09-04', memo: 'Lunch' },
      ]);

      const limited = await searchEntries({ userId: ADA }, { memo: 'rent' }, 1);
      const range = await searchEntries({ userId: ADA }, { to: '2026-09-02' }, 1);

      expect(idsOf(limited)).toEqual([idOf(2)]);
      expect(idsOf(range)).toEqual([idOf(1)]);
    });

    it('applies each of the other criteria before the limit, matching a Title whole and ignoring case', async () => {
      const onPayable = [
        { account: EXPENSES, accountName: 'Expenses', side: 'debit', amount: 700 as Money },
        { account: PAYABLE, accountName: 'Accounts payable', side: 'credit', amount: 700 as Money },
      ] as Entry['lines'];
      const { searchEntries } = await held([
        { entryDate: '2026-09-01', title: 'Rent', lines: onPayable },
        { entryDate: '2026-09-02', title: 'Rent bonus' },
        { entryDate: '2026-09-03' },
      ]);

      expect(idsOf(await searchEntries({ userId: ADA }, { account: PAYABLE }, 1))).toEqual([idOf(0)]);
      expect(idsOf(await searchEntries({ userId: ADA }, { title: 'rEnT' }, 1))).toEqual([idOf(0)]);
      expect(idsOf(await searchEntries({ userId: ADA }, { from: '2026-09-02' }, 5))).toEqual([
        idOf(2),
        idOf(1),
      ]);
      expect(idsOf(await searchEntries({ userId: ADA }, { from: '2026-09-02', to: '2026-09-02' }, 5))).toEqual([
        idOf(1),
      ]);
    });

    it('leaves out a Reversal and the Entry it reverses, and does not count them toward the limit', async () => {
      const { memory, searchEntries } = await held([
        { entryDate: '2026-09-01' },
        { entryDate: '2026-09-02' },
        { entryDate: '2026-09-03' },
      ]);
      const doomed = memory.rows.find((row) => row.entry.id === idOf(2));
      expect(doomed).toBeDefined();
      if (doomed === undefined) return;
      await memory.entries.saveReversal(
        ADA,
        makeReversal(doomed.entry, {
          id: idOf(9),
          createdAt: new Date('2026-10-01T00:00:00Z'),
          enteredAt: new Date('2026-10-01T00:00:00Z'),
        }),
      );

      expect(idsOf(await searchEntries({ userId: ADA }, NO_CRITERIA, 2))).toEqual([idOf(1), idOf(0)]);
    });
  });

  it('passes a repository failure through as the result', async () => {
    const searchEntries = createSearchEntries({
      entries: holding(() =>
        Promise.resolve(err(domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.'))),
      ),
      accounts,
    });

    const found = await searchEntries({ userId: ADA }, NO_CRITERIA);

    expect(isErr(found)).toBe(true);
    if (!isErr(found)) return;
    expect(found.error.code).toBe('DEPENDENCY_UNAVAILABLE');
  });

  it('searches the books of the signed-in User, and nobody else', async () => {
    expect(isOk(made)).toBe(true);
    if (!isOk(made)) return;
    const own = made.value;
    const searchEntries = createSearchEntries({
      entries: holding((userId) => Promise.resolve(ok(userId === ADA ? [own] : []))),
      accounts,
    });

    const found = await searchEntries({ userId: ADA }, NO_CRITERIA);

    expect(isOk(found) && found.value).toEqual([own]);
  });

  it('searches with the criteria it was given, so a day range narrows the answer', async () => {
    expect(isOk(made)).toBe(true);
    if (!isOk(made)) return;
    const september = made.value;
    const october: Entry = { ...september, entryDate: '2026-10-04' };
    const searchEntries = createSearchEntries({
      entries: holdingMatching([october, september]),
      accounts,
    });

    const found = await searchEntries({ userId: ADA }, { from: '2026-10-01' });

    expect(isOk(found) && found.value).toEqual([october]);
  });

  it('searches with each end of a range on its own, and with neither', async () => {
    expect(isOk(made)).toBe(true);
    if (!isOk(made)) return;
    const september = made.value;
    const october: Entry = { ...september, entryDate: '2026-10-04' };
    const searchEntries = createSearchEntries({
      entries: holdingMatching([october, september]),
      accounts,
    });

    const upTo = await searchEntries({ userId: ADA }, { to: '2026-09-30' });
    const between = await searchEntries(
      { userId: ADA },
      { from: '2026-10-01', to: '2026-10-31' },
    );
    const everything = await searchEntries({ userId: ADA }, NO_CRITERIA);

    expect(isOk(upTo) && upTo.value).toEqual([september]);
    expect(isOk(between) && between.value).toEqual([october]);
    expect(isOk(everything) && everything.value).toEqual([october, september]);
  });

  it('searches with the Account it was given, so it narrows the answer too', async () => {
    expect(isOk(made)).toBe(true);
    if (!isOk(made)) return;
    const touchingCash = made.value;
    const onAccount: Entry = {
      ...touchingCash,
      lines: [
        { account: EXPENSES, accountName: 'Expenses', side: 'debit', amount: 12500 as Money },
        {
          account: PAYABLE,
          accountName: 'Accounts payable',
          side: 'credit',
          amount: 12500 as Money,
        },
      ],
    };
    const searchEntries = createSearchEntries({
      entries: holdingMatching([onAccount, touchingCash]),
      accounts,
    });

    const found = await searchEntries({ userId: ADA }, { account: CASH });

    expect(isOk(found) && found.value).toEqual([touchingCash]);
  });

  it('narrows by the Account and the range together, with `and`', async () => {
    expect(isOk(made)).toBe(true);
    if (!isOk(made)) return;
    const september = made.value;
    const october: Entry = { ...september, entryDate: '2026-10-04' };
    const searchEntries = createSearchEntries({
      entries: holdingMatching([october, september]),
      accounts,
    });

    const both = await searchEntries({ userId: ADA }, { from: '2026-10-01', account: CASH });
    const otherAccount = await searchEntries(
      { userId: ADA },
      { from: '2026-10-01', account: SALES },
    );

    expect(isOk(both) && both.value).toEqual([october]);
    expect(isOk(otherAccount) && otherAccount.value).toEqual([]);
  });

  it("refuses another User's Account, which is outside the chart of accounts, and searches nothing", async () => {
    const searched: UserId[] = [];
    const searchEntries = createSearchEntries({
      entries: holding((userId) => {
        searched.push(userId);
        return Promise.resolve(ok([]));
      }),
      accounts,
    });

    const found = await searchEntries({ userId: ADA }, { account: GRACES_CASH });

    expect(isErr(found) && found.error.code).toBe('INVALID_INPUT');
    expect(searched).toEqual([]);
  });

  it('passes a failure to read the chart of accounts through as the result', async () => {
    const down = domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.');
    const searchEntries = createSearchEntries({
      entries: holding(() => Promise.resolve(ok([]))),
      accounts: { ...inMemoryAccounts().accounts, readChart: () => Promise.resolve(err(down)) },
    });

    expect(await searchEntries({ userId: ADA }, NO_CRITERIA)).toEqual(err(down));
  });

  it('refuses a range that ends before it starts, and searches nothing', async () => {
    expect(isOk(made)).toBe(true);
    if (!isOk(made)) return;
    const searchEntries = createSearchEntries({ entries: holdingMatching([made.value]), accounts });

    const found = await searchEntries(
      { userId: ADA },
      { from: '2026-09-30', to: '2026-09-01' },
    );

    expect(isErr(found)).toBe(true);
    expect(isErr(found) && found.error.code).toBe('INVALID_INPUT');
  });

  it('searches with the memo term it was given, so it narrows the answer too', async () => {
    expect(isOk(made)).toBe(true);
    if (!isOk(made)) return;
    const supplies = made.value;
    const rent: Entry = { ...supplies, memo: 'Office rent' };
    const searchEntries = createSearchEntries({
      entries: holdingMatching([rent, supplies]),
      accounts,
    });

    const found = await searchEntries({ userId: ADA }, { memo: 'supplies' });

    expect(isOk(found) && found.value).toEqual([supplies]);
  });

  it('searches with the term trimmed, and with a whitespace term not at all', async () => {
    expect(isOk(made)).toBe(true);
    if (!isOk(made)) return;
    const supplies = made.value;
    const rent: Entry = { ...supplies, memo: 'Office rent' };
    const searchEntries = createSearchEntries({
      entries: holdingMatching([rent, supplies]),
      accounts,
    });

    const trimmed = await searchEntries({ userId: ADA }, { memo: '  supplies  ' });
    const blank = await searchEntries({ userId: ADA }, { memo: '   ' });

    expect(isOk(trimmed) && trimmed.value).toEqual([supplies]);
    expect(isOk(blank) && blank.value).toEqual([rent, supplies]);
  });

  it('narrows by the memo, the Account and the range together, with `and`', async () => {
    expect(isOk(made)).toBe(true);
    if (!isOk(made)) return;
    const september = made.value;
    const october: Entry = { ...september, entryDate: '2026-10-04', memo: 'Office rent' };
    const searchEntries = createSearchEntries({
      entries: holdingMatching([october, september]),
      accounts,
    });

    const all = await searchEntries(
      { userId: ADA },
      { from: '2026-10-01', account: CASH, memo: 'rent' },
    );
    const wrongMemo = await searchEntries(
      { userId: ADA },
      { from: '2026-10-01', account: CASH, memo: 'supplies' },
    );

    expect(isOk(all) && all.value).toEqual([october]);
    expect(isOk(wrongMemo) && wrongMemo.value).toEqual([]);
  });

  it('refuses a memo term longer than a memo can be, and searches nothing', async () => {
    expect(isOk(made)).toBe(true);
    if (!isOk(made)) return;
    const searchEntries = createSearchEntries({ entries: holdingMatching([made.value]), accounts });

    const found = await searchEntries({ userId: ADA }, { memo: 'a'.repeat(MEMO_MAX_LENGTH + 1) });

    expect(isErr(found)).toBe(true);
    expect(isErr(found) && found.error.code).toBe('INVALID_INPUT');
  });

  it('searches with the Title trimmed, and with a whitespace Title not at all', async () => {
    expect(isOk(made)).toBe(true);
    if (!isOk(made)) return;
    const stationers = made.value;
    const rent: Entry = { ...stationers, title: 'Rent' };
    const searchEntries = createSearchEntries({
      entries: holdingMatching([rent, stationers]),
      accounts,
    });

    const trimmed = await searchEntries({ userId: ADA }, { title: '  rent  ' });
    const blank = await searchEntries({ userId: ADA }, { title: '   ' });

    expect(isOk(trimmed) && trimmed.value).toEqual([rent]);
    expect(isOk(blank) && blank.value).toEqual([rent, stationers]);
  });

  it('refuses a Title longer than a Title can be, and searches nothing', async () => {
    expect(isOk(made)).toBe(true);
    if (!isOk(made)) return;
    const searchEntries = createSearchEntries({ entries: holdingMatching([made.value]), accounts });

    const found = await searchEntries({ userId: ADA }, { title: 'a'.repeat(TITLE_MAX_LENGTH + 1) });

    expect(isErr(found) && found.error.code).toBe('INVALID_INPUT');
  });

  it('refuses to search for nobody, as unauthenticated', async () => {
    const searchEntries = createSearchEntries({
      entries: holding(() => Promise.resolve(ok([]))),
      accounts,
    });

    const found = await searchEntries(SIGNED_OUT, NO_CRITERIA);

    expect(isErr(found) && found.error.code).toBe('UNAUTHENTICATED');
  });
});
