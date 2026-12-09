import { describe, expect, it } from 'vitest';
import { compareBalances, SKIPPED_NOTE } from '../balances-comparison';

type Account = { account: string; name: string; accountType: string; balance: number };

const cash = (balance: number): Account => ({ account: 'a-cash', name: 'Cash', accountType: 'asset', balance });
const loan = (balance: number): Account => ({ account: 'a-loan', name: 'Loan', accountType: 'liability', balance });

const seedUser = (
  name: string,
  accounts: readonly Account[],
  onReference: number,
  onLatest: { day: string; amount: number } | null = { day: '2026-03-01', amount: 90 },
) => ({
  seedUser: name,
  entries: [],
  accounts,
  netWorthOnReferenceDate: { day: '2026-01-15', amount: onReference },
  netWorthOnLatestDay: onLatest,
});

const summary = (seedUsers: readonly unknown[], formatVersion: unknown = 2): string =>
  JSON.stringify({ formatVersion, seedUsers });

const BOOKS = summary([
  seedUser('seed-typical-en', [cash(100), loan(10)], 90),
  seedUser('seed-edge-ko', [cash(7)], 7, null),
]);

describe('compareBalances', () => {
  it('passes equal summaries and has nothing to say', () => {
    expect(compareBalances(BOOKS, BOOKS, [])).toEqual({
      skipped: false,
      judgement: { problems: [], covered: [], unused: [] },
    });
  });

  it('fails a changed Account balance, naming the Seed User, the Account and both values', () => {
    const head = summary([
      seedUser('seed-typical-en', [cash(107), loan(10)], 90),
      seedUser('seed-edge-ko', [cash(7)], 7, null),
    ]);

    expect(compareBalances(BOOKS, head, []).judgement.problems).toEqual([
      'Seed User seed-typical-en, Account Cash (a-cash): balance before 100, after 107',
    ]);
  });

  it('fails a changed Net worth on the reference date, naming the Seed User, the day and both values', () => {
    const head = summary([
      seedUser('seed-typical-en', [cash(100), loan(10)], 91),
      seedUser('seed-edge-ko', [cash(7)], 7, null),
    ]);

    expect(compareBalances(BOOKS, head, []).judgement.problems).toEqual([
      'Seed User seed-typical-en, Net worth on the reference date: before 90 on 2026-01-15, after 91 on 2026-01-15',
    ]);
  });

  it('fails a changed Net worth on the latest day, and a latest day that moved with the same amount', () => {
    const changed = summary([
      seedUser('seed-typical-en', [cash(100), loan(10)], 90, { day: '2026-03-01', amount: 80 }),
      seedUser('seed-edge-ko', [cash(7)], 7, null),
    ]);
    const moved = summary([
      seedUser('seed-typical-en', [cash(100), loan(10)], 90, { day: '2026-03-02', amount: 90 }),
      seedUser('seed-edge-ko', [cash(7)], 7, null),
    ]);

    expect(compareBalances(BOOKS, changed, []).judgement.problems).toEqual([
      'Seed User seed-typical-en, Net worth on the latest day of an Entry: before 90 on 2026-03-01, after 80 on 2026-03-01',
    ]);
    expect(compareBalances(BOOKS, moved, []).judgement.problems).toEqual([
      'Seed User seed-typical-en, Net worth on the latest day of an Entry: before 90 on 2026-03-01, after 90 on 2026-03-02',
    ]);
  });

  it('fails a latest day that appears or disappears', () => {
    const head = summary([
      seedUser('seed-typical-en', [cash(100), loan(10)], 90, null),
      seedUser('seed-edge-ko', [cash(7)], 7, { day: '2026-01-01', amount: 7 }),
    ]);

    expect(compareBalances(BOOKS, head, []).judgement.problems).toEqual([
      'Seed User seed-edge-ko, Net worth on the latest day of an Entry: before absent, after 7 on 2026-01-01',
      'Seed User seed-typical-en, Net worth on the latest day of an Entry: before 90 on 2026-03-01, after absent',
    ]);
  });

  it('names every difference, an Account balance and a Net worth together', () => {
    const head = summary([
      seedUser('seed-typical-en', [cash(110), loan(10)], 80),
      seedUser('seed-edge-ko', [cash(7)], 7, null),
    ]);

    expect(compareBalances(BOOKS, head, []).judgement.problems).toHaveLength(2);
  });

  it('fails an Account that appears or disappears, showing the missing side as absent', () => {
    const head = summary([
      seedUser('seed-typical-en', [cash(100), { ...loan(0), account: 'a-new', name: 'New' }], 90),
      seedUser('seed-edge-ko', [cash(7)], 7, null),
    ]);

    expect(compareBalances(BOOKS, head, []).judgement.problems).toEqual([
      'Seed User seed-typical-en, Account Loan (a-loan): balance before 10, after absent',
      'Seed User seed-typical-en, Account New (a-new): balance before absent, after 0',
    ]);
  });

  it('fails a Seed User that appears or disappears', () => {
    const head = summary([seedUser('seed-typical-en', [cash(100), loan(10)], 90), seedUser('seed-new-ja', [], 0, null)]);

    expect(compareBalances(BOOKS, head, []).judgement.problems).toEqual([
      'Seed User seed-edge-ko: present before, absent after',
      'Seed User seed-new-ja: absent before, present after',
    ]);
  });

  it('lets a difference pass when a migration declares changesBalances, and summarises it with the declaration', () => {
    const head = summary([
      seedUser('seed-typical-en', [cash(107), loan(10)], 97),
      seedUser('seed-edge-ko', [cash(7)], 7, null),
    ]);

    expect(compareBalances(BOOKS, head, ['0019_x', '0020_y']).judgement).toEqual({
      problems: [],
      covered: [
        'Seed User seed-typical-en, Account Cash (a-cash): balance before 100, after 107 (declared by 0019_x, 0020_y)',
        'Seed User seed-typical-en, Net worth on the reference date: before 90 on 2026-01-15, after 97 on 2026-01-15 (declared by 0019_x, 0020_y)',
      ],
      unused: [],
    });
  });

  it('reports a declaration that allowed a change which did not happen, without failing', () => {
    expect(compareBalances(BOOKS, BOOKS, ['0019_x']).judgement).toEqual({
      problems: [],
      covered: [],
      unused: ['0019_x declares changesBalances, which did not happen'],
    });
  });

  it('skips the comparison when the base has no summary, and fails nothing', () => {
    expect(compareBalances(undefined, BOOKS, [])).toEqual({
      skipped: true,
      judgement: { problems: [], covered: [], unused: [] },
    });
    expect(SKIPPED_NOTE).toContain('base commit has no db:summarize');
  });

  it('fails summaries of mismatched format versions even when each reads on its own', () => {
    const base = summary([], 1);

    const { skipped, judgement } = compareBalances(base, BOOKS, ['0019_x']);

    expect(skipped).toBe(false);
    expect(judgement.problems).toEqual(['The base summary has format version 1, and this check reads only 2.']);
    expect(judgement.covered).toEqual([]);
  });

  it.each([1, 3, '2', null])('fails a head summary with the format version %j, whatever is declared', (version) => {
    const { judgement } = compareBalances(BOOKS, summary([], version), ['0019_x']);

    expect(judgement.problems).toHaveLength(1);
    expect(judgement.problems[0]).toContain('The head summary has format version');
  });

  it('fails a summary with no format version', () => {
    expect(compareBalances(BOOKS, JSON.stringify({ seedUsers: [] }), []).judgement.problems).toEqual([
      'The head summary has format version none, and this check reads only 2.',
    ]);
  });

  it('names both summaries when neither can be read', () => {
    expect(compareBalances('', 'not json', []).judgement.problems).toEqual([
      'The base summary of the books is not JSON.',
      'The head summary of the books is not JSON.',
    ]);
  });

  it.each([
    'null',
    '[]',
    JSON.stringify({ formatVersion: 2 }),
    JSON.stringify({ formatVersion: 2, seedUsers: {} }),
    summary([7]),
    summary([{ seedUser: 1, accounts: [] }]),
    summary([{ seedUser: 's', netWorthOnReferenceDate: { day: 'd', amount: 1 }, netWorthOnLatestDay: null }]),
    summary([{ seedUser: 's', accounts: [], netWorthOnLatestDay: null }]),
    summary([{ seedUser: 's', accounts: [], netWorthOnReferenceDate: { day: 'd', amount: 1 } }]),
    summary([{ seedUser: 's', accounts: [], netWorthOnReferenceDate: { day: 'd', amount: '1' }, netWorthOnLatestDay: null }]),
    summary([{ seedUser: 's', accounts: [], netWorthOnReferenceDate: { day: 'd', amount: 1 }, netWorthOnLatestDay: { day: 1, amount: 1 } }]),
    summary([{ ...seedUser('s', [], 0), accounts: [{ account: 'a', name: 'n' }] }]),
    summary([{ ...seedUser('s', [], 0), accounts: [{ account: 1, name: 'n', balance: 1 }] }]),
    summary([{ ...seedUser('s', [], 0), accounts: [{ account: 'a', name: 1, balance: 1 }] }]),
    summary([{ ...seedUser('s', [], 0), accounts: {} }]),
  ])('fails a head summary that does not list the figures it should: %s', (head) => {
    expect(compareBalances(BOOKS, head, []).judgement.problems).toEqual([
      'The head summary does not list Seed Users with their Account balances and Net worth.',
    ]);
  });
});
