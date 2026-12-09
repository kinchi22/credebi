import { describe, expect, it } from 'vitest';
import { judgeBooks, readDeclarations, type BookRecord } from '../books-comparison';
import { checkEntryBalance } from '../entry-balance';

const entry = (id: string, debits: number, credits: number) => ({
  entry: id,
  balanced: debits === credits && debits > 0,
  debits,
  credits,
});

const summary = (seedUsers: readonly unknown[], formatVersion: unknown = 2): string =>
  JSON.stringify({ formatVersion, seedUsers });

describe('checkEntryBalance', () => {
  it('passes books whose Entries are all Balanced', () => {
    const books = summary([
      { seedUser: 'seed-typical-en', entries: [entry('e1', 100, 100), entry('e2', 5, 5)] },
      { seedUser: 'seed-edge-ko', entries: [entry('e3', 70, 70)] },
    ]);

    expect(checkEntryBalance(books)).toEqual([]);
  });

  it('passes books with no Seed User', () => {
    expect(checkEntryBalance(summary([]))).toEqual([]);
  });

  it('fails an Unbalanced Entry, naming it, its Seed User and its totals', () => {
    const books = summary([
      { seedUser: 'seed-typical-en', entries: [entry('e1', 100, 100)] },
      { seedUser: 'seed-edge-ko', entries: [entry('e2', 70, 70), entry('e3', 71, 70)] },
    ]);

    expect(checkEntryBalance(books)).toEqual([
      'Entry e3 of Seed User seed-edge-ko is Unbalanced: debits 71, credits 70.',
    ]);
  });

  it('names every Unbalanced Entry, however many there are', () => {
    const entries = Array.from({ length: 30 }, (_, index) => entry(`e${String(index)}`, index + 1, 0));
    const problems = checkEntryBalance(summary([{ seedUser: 'seed-complex-en', entries }]));

    expect(problems).toHaveLength(30);
    expect(problems.at(-1)).toContain('Entry e29 of Seed User seed-complex-en');
  });

  it('fails an Entry with no lines, whose totals are zero', () => {
    const books = summary([{ seedUser: 'seed-typical-en', entries: [entry('e1', 0, 0)] }]);

    expect(checkEntryBalance(books)).toEqual([
      'Entry e1 of Seed User seed-typical-en is Unbalanced: debits 0, credits 0.',
    ]);
  });

  it.each([1, 3, '2', null])('fails a format version it does not know: %s', (version) => {
    const problems = checkEntryBalance(summary([], version));

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('format version');
    expect(problems[0]).toContain('does not know');
  });

  it('fails a summary that states no format version', () => {
    expect(checkEntryBalance(JSON.stringify({ seedUsers: [] }))[0]).toContain('does not know');
  });

  it('fails an unknown format version before it reads the Entries', () => {
    const books = summary([{ seedUser: 'seed-typical-en', entries: [entry('e1', 1, 2)] }], 3);

    expect(checkEntryBalance(books)).toHaveLength(1);
    expect(checkEntryBalance(books)[0]).not.toContain('e1');
  });

  it.each(['', 'not json', '{"formatVersion":1', 'null', '[]'])('fails a summary that is not readable: %j', (text) => {
    expect(checkEntryBalance(text)).toHaveLength(1);
  });

  it.each([
    { formatVersion: 2 },
    { formatVersion: 2, seedUsers: {} },
    { formatVersion: 2, seedUsers: [{ seedUser: 'seed-typical-en' }] },
    { formatVersion: 2, seedUsers: [{ entries: [] }] },
    { formatVersion: 2, seedUsers: [7] },
    { formatVersion: 2, seedUsers: [{ seedUser: 's', entries: [{ entry: 'e1', balanced: true, debits: 1 }] }] },
    { formatVersion: 2, seedUsers: [{ seedUser: 's', entries: [{ entry: 'e1', balanced: 'yes', debits: 1, credits: 1 }] }] },
    { formatVersion: 2, seedUsers: [{ seedUser: 's', entries: [{ entry: 1, balanced: true, debits: 1, credits: 1 }] }] },
    { formatVersion: 2, seedUsers: [{ seedUser: 's', entries: [{ entry: 'e', balanced: true, debits: '1', credits: 1 }] }] },
    { formatVersion: 2, seedUsers: [{ seedUser: 's', entries: [{ entry: 'e', balanced: true, debits: 1, credits: '1' }] }] },
    { formatVersion: 2, seedUsers: [{ seedUser: 's', entries: [null] }] },
  ])('fails a summary that does not list Entries as it should: %j', (body) => {
    expect(checkEntryBalance(JSON.stringify(body))).toEqual(['The summary does not list Seed Users with their Entries.']);
  });

  it('fails the same Entry while the row comparison passes because entry_lines.amount is declared', () => {
    const types = { entry_id: 'uuid', line_number: 'smallint', amount: 'bigint' };
    const table = (amount: string): BookRecord[string] => ({
      primaryKey: ['entry_id', 'line_number'],
      count: 1,
      rows: [{ entry_id: 'e1', line_number: '1', amount }],
    });
    const declared = readDeclarations(
      [{ file: '0018_x.json', text: JSON.stringify({ tables: { entry_lines: { changeColumns: ['amount'] } } }) }],
      ['0018_x'],
      ['0018_x'],
    );
    const judgement = judgeBooks(
      { entry_lines: table('100') },
      { entry_lines: table('101') },
      { base: { entry_lines: types }, head: { entry_lines: types } },
      declared.declarations,
    );
    const books = summary([{ seedUser: 'seed-typical-en', entries: [entry('e1', 101, 100)] }]);

    expect(judgement.problems).toEqual([]);
    expect(checkEntryBalance(books)).toEqual([
      'Entry e1 of Seed User seed-typical-en is Unbalanced: debits 101, credits 100.',
    ]);
  });
});
