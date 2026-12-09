import { describe, expect, it } from 'vitest';
import {
  columnsOf,
  judgeBooks,
  readDeclarations,
  type BookRecord,
  type Declaration,
  type Row,
  type SnapshotColumns,
  type Snapshots,
} from '../books-comparison';

const compareBooks = (before: BookRecord, after: BookRecord, snapshots: Snapshots): readonly string[] =>
  judgeBooks(before, after, snapshots, []).problems;

const lines = (rows: readonly Row[], primaryKey: readonly string[] = ['id']): BookRecord[string] => ({
  primaryKey,
  count: rows.length,
  rows,
});

const columns = (table: string, types: Readonly<Record<string, string>>): SnapshotColumns => ({
  [table]: types,
});

const same = (table: string, types: Readonly<Record<string, string>>): Snapshots => ({
  base: columns(table, types),
  head: columns(table, types),
});

const TYPES = { id: 'uuid', amount: 'bigint', note: 'text' };

const book = (rows: readonly Row[]): BookRecord => ({ entry_lines: lines(rows) });

const before = book([
  { id: 'a', amount: '100', note: 'x' },
  { id: 'b', amount: '200', note: 'y' },
]);

describe('compareBooks', () => {
  it('passes when no data changed', () => {
    expect(compareBooks(before, before, same('entry_lines', TYPES))).toEqual([]);
  });

  it('passes when rows come back in another order', () => {
    const reordered = book([
      { id: 'b', amount: '200', note: 'y' },
      { id: 'a', amount: '100', note: 'x' },
    ]);

    expect(compareBooks(before, reordered, same('entry_lines', TYPES))).toEqual([]);
  });

  it('fails a removed row, naming table and key', () => {
    const after = book([{ id: 'a', amount: '100', note: 'x' }]);

    const problems = compareBooks(before, after, same('entry_lines', TYPES));

    expect(problems).toContain('entry_lines: row count before 2, after 1');
    expect(problems).toContain('entry_lines, key {"id":"b"}, column id: before "b", after absent');
    expect(problems).toContain('entry_lines, key {"id":"b"}, column amount: before "200", after absent');
    expect(problems).toContain('entry_lines, key {"id":"b"}, column note: before "y", after absent');
  });

  it('fails an added row, naming table and key', () => {
    const after = book([...(before['entry_lines']?.rows ?? []), { id: 'c', amount: '1', note: 'z' }]);

    const problems = compareBooks(before, after, same('entry_lines', TYPES));

    expect(problems).toContain('entry_lines: row count before 2, after 3');
    expect(problems).toContain('entry_lines, key {"id":"c"}, column id: before absent, after "c"');
    expect(problems).toContain('entry_lines, key {"id":"c"}, column amount: before absent, after "1"');
    expect(problems).toContain('entry_lines, key {"id":"c"}, column note: before absent, after "z"');
  });

  it('fails a changed value of an unchanged column, naming table, key, column and both values', () => {
    const after = book([
      { id: 'a', amount: '100', note: 'x' },
      { id: 'b', amount: '250', note: 'y' },
    ]);

    expect(compareBooks(before, after, same('entry_lines', TYPES))).toEqual([
      'entry_lines, key {"id":"b"}, column amount: before "200", after "250"',
    ]);
  });

  it('fails a value that became null', () => {
    const after = book([
      { id: 'a', amount: '100', note: null },
      { id: 'b', amount: '200', note: 'y' },
    ]);

    expect(compareBooks(before, after, same('entry_lines', TYPES))).toEqual([
      'entry_lines, key {"id":"a"}, column note: before "x", after null',
    ]);
  });

  it('compares structured values whatever the order of their keys', () => {
    const nested = (value: unknown): BookRecord => book([{ id: 'a', amount: '1', note: value }]);

    expect(
      compareBooks(nested({ a: [1, { c: 2, d: 3 }], b: 1 }), nested({ b: 1, a: [1, { d: 3, c: 2 }] }), same('entry_lines', TYPES)),
    ).toEqual([]);
    expect(
      compareBooks(nested({ a: [1, 2] }), nested({ a: [2, 1] }), same('entry_lines', TYPES)),
    ).toHaveLength(1);
  });

  it('does not compare a column added between the snapshots', () => {
    const after = book([
      { id: 'a', amount: '100', note: 'x', extra: 'new' },
      { id: 'b', amount: '200', note: 'y', extra: 'new' },
    ]);
    const snapshots: Snapshots = {
      base: columns('entry_lines', TYPES),
      head: columns('entry_lines', { ...TYPES, extra: 'text' }),
    };

    expect(compareBooks(before, after, snapshots)).toEqual([]);
  });

  it('does not compare a column dropped between the snapshots', () => {
    const after = book([
      { id: 'a', amount: '100' },
      { id: 'b', amount: '200' },
    ]);
    const snapshots: Snapshots = {
      base: columns('entry_lines', TYPES),
      head: columns('entry_lines', { id: 'uuid', amount: 'bigint' }),
    };

    expect(compareBooks(before, after, snapshots)).toEqual([]);
  });

  it('does not compare a column retyped between the snapshots', () => {
    const after = book([
      { id: 'a', amount: '100', note: 1 },
      { id: 'b', amount: '200', note: 2 },
    ]);
    const snapshots: Snapshots = {
      base: columns('entry_lines', TYPES),
      head: columns('entry_lines', { ...TYPES, note: 'integer' }),
    };

    expect(compareBooks(before, after, snapshots)).toEqual([]);
  });

  it('still compares the columns beside a changed one', () => {
    const after = book([
      { id: 'a', amount: '999', note: 1 },
      { id: 'b', amount: '200', note: 2 },
    ]);
    const snapshots: Snapshots = {
      base: columns('entry_lines', TYPES),
      head: columns('entry_lines', { ...TYPES, note: 'integer' }),
    };

    expect(compareBooks(before, after, snapshots)).toEqual([
      'entry_lines, key {"id":"a"}, column amount: before "100", after "999"',
    ]);
  });

  it('compares a table whose primary key changed by row count only', () => {
    const after: BookRecord = {
      entry_lines: lines(
        [
          { id: 'a', amount: '1', note: 'q' },
          { id: 'b', amount: '2', note: 'r' },
        ],
        ['id', 'note'],
      ),
    };

    expect(compareBooks(before, after, same('entry_lines', TYPES))).toEqual([]);
    expect(
      compareBooks(before, { entry_lines: lines([{ id: 'a', amount: '1', note: 'q' }], ['id', 'note']) }, same('entry_lines', TYPES)),
    ).toEqual(['entry_lines: row count before 2, after 1']);
  });

  it('compares a table whose primary key column was retyped by row count only', () => {
    const after = book([
      { id: 1, amount: '5', note: 'q' },
      { id: 2, amount: '6', note: 'r' },
    ]);
    const snapshots: Snapshots = {
      base: columns('entry_lines', TYPES),
      head: columns('entry_lines', { ...TYPES, id: 'integer' }),
    };

    expect(compareBooks(before, after, snapshots)).toEqual([]);
  });

  it('pairs rows of a composite primary key by every column of it', () => {
    const composite = (rows: readonly Row[]): BookRecord => ({
      entry_lines: lines(rows, ['entry_id', 'line_number']),
    });
    const types = { entry_id: 'uuid', line_number: 'smallint', amount: 'bigint' };
    const first = composite([
      { entry_id: 'e', line_number: 1, amount: '10' },
      { entry_id: 'e', line_number: 2, amount: '20' },
    ]);
    const second = composite([
      { entry_id: 'e', line_number: 1, amount: '10' },
      { entry_id: 'e', line_number: 2, amount: '21' },
    ]);

    expect(compareBooks(first, second, same('entry_lines', types))).toEqual([
      'entry_lines, key {"entry_id":"e","line_number":2}, column amount: before "20", after "21"',
    ]);
  });

  it('compares a table without a primary key by row count only', () => {
    const keyless = (rows: readonly Row[]): BookRecord => ({ entry_lines: lines(rows, []) });

    expect(compareBooks(keyless([{ amount: '1' }]), keyless([{ amount: '2' }]), same('entry_lines', TYPES))).toEqual([]);
    expect(compareBooks(keyless([{ amount: '1' }]), keyless([]), same('entry_lines', TYPES))).toEqual([
      'entry_lines: row count before 1, after 0',
    ]);
  });

  it('does not compare a table the head snapshot no longer holds', () => {
    const snapshots: Snapshots = { base: columns('entry_lines', TYPES), head: {} };

    expect(compareBooks(before, {}, snapshots)).toEqual([]);
  });

  it('passes a table the base snapshot did not hold while it holds no rows', () => {
    const snapshots: Snapshots = { base: {}, head: columns('entry_lines', TYPES) };

    expect(compareBooks(before, book([]), snapshots)).toEqual([]);
  });

  it('fails a table the base snapshot did not hold once it holds rows, naming it and its count', () => {
    const snapshots: Snapshots = { base: {}, head: columns('entry_lines', TYPES) };

    expect(compareBooks({}, book([{ id: 'a' }, { id: 'b' }]), snapshots)).toEqual([
      'entry_lines: new table holds 2 rows, none may exist after the migration',
    ]);
  });

  it('does not report a table that neither snapshot holds', () => {
    expect(compareBooks({}, book([{ id: 'a' }]), { base: {}, head: {} })).toEqual([]);
  });

  it('fails a row that moved to another User, naming the table, key and both owners', () => {
    const owned = (user: string): BookRecord => book([{ id: 'a', user_id: user }]);
    const types = { id: 'uuid', user_id: 'uuid' };

    expect(compareBooks(owned('ada'), owned('grace'), same('entry_lines', types))).toEqual([
      'entry_lines, key {"id":"a"}, column user_id: before "ada", after "grace"',
    ]);
  });

  it('fails a table the after record lacks although the head snapshot holds it', () => {
    expect(compareBooks(before, {}, same('entry_lines', TYPES))).toEqual([
      'entry_lines: missing from the record taken after the migration',
    ]);
  });

  it('reports every table, in order of name', () => {
    const two = (lines_: readonly Row[], accounts: readonly Row[]): BookRecord => ({
      entry_lines: lines(lines_),
      accounts: lines(accounts),
    });
    const snapshots: Snapshots = {
      base: { entry_lines: { id: 'uuid' }, accounts: { id: 'uuid' } },
      head: { entry_lines: { id: 'uuid' }, accounts: { id: 'uuid' } },
    };

    const problems = compareBooks(two([{ id: 'a' }], [{ id: 'x' }]), two([], []), snapshots);

    expect(problems).toEqual([
      'accounts: row count before 1, after 0',
      'accounts, key {"id":"x"}, column id: before "x", after absent',
      'entry_lines: row count before 1, after 0',
      'entry_lines, key {"id":"a"}, column id: before "a", after absent',
    ]);
  });
});

describe('columnsOf', () => {
  const snapshot = (tables: unknown): string => JSON.stringify({ tables });

  it('reads each table with the type of each column, by name', () => {
    const read = columnsOf(
      snapshot({
        'public.accounts': {
          name: 'accounts',
          columns: { id: { name: 'id', type: 'uuid' }, label: { name: 'label', type: 'text' } },
        },
      }),
    );

    expect(read).toEqual({ accounts: { id: 'uuid', label: 'text' } });
  });

  it.each([
    ['not JSON', 'nope'],
    ['no tables', '{}'],
    ['a table without columns', snapshot({ t: { name: 't' } })],
    ['a table without a name', snapshot({ t: { columns: {} } })],
    ['a column without a type', snapshot({ t: { name: 't', columns: { c: { name: 'c' } } } })],
    ['a column without a name', snapshot({ t: { name: 't', columns: { c: { type: 'text' } } } })],
  ])('throws on a snapshot with %s', (_name, text) => {
    expect(() => columnsOf(text)).toThrow();
  });
});

const declare = (tag: string, tables: Declaration['tables']): Declaration => ({ tag, changesBalances: false, tables });

const only = (table: string, allowed: Partial<Declaration['tables'][string]>): Declaration['tables'] => ({
  [table]: { addRows: false, removeRows: false, changeColumns: [], ...allowed },
});

describe('judgeBooks with a Data change declaration', () => {
  const snapshots = same('entry_lines', TYPES);

  it('passes a declared row removal and says which declaration covered it', () => {
    const after = book([{ id: 'a', amount: '100', note: 'x' }]);

    const judgement = judgeBooks(before, after, snapshots, [declare('0018_prune', only('entry_lines', { removeRows: true }))]);

    expect(judgement.problems).toEqual([]);
    expect(judgement.covered).toContain('entry_lines: row count before 2, after 1 (declared by 0018_prune)');
    expect(judgement.covered).toContain(
      'entry_lines, key {"id":"b"}, column amount: before "200", after absent (declared by 0018_prune)',
    );
    expect(judgement.unused).toEqual([]);
  });

  it('passes a declared row addition', () => {
    const after = book([...(before['entry_lines']?.rows ?? []), { id: 'c', amount: '1', note: 'z' }]);

    const judgement = judgeBooks(before, after, snapshots, [declare('0018_seed', only('entry_lines', { addRows: true }))]);

    expect(judgement.problems).toEqual([]);
    expect(judgement.covered).toContain('entry_lines: row count before 2, after 3 (declared by 0018_seed)');
  });

  it('passes a declared column change and still fails an undeclared column beside it', () => {
    const after = book([
      { id: 'a', amount: '999', note: 'changed' },
      { id: 'b', amount: '200', note: 'y' },
    ]);

    const judgement = judgeBooks(before, after, snapshots, [
      declare('0018_fix', only('entry_lines', { changeColumns: ['amount'] })),
    ]);

    expect(judgement.problems).toEqual(['entry_lines, key {"id":"a"}, column note: before "x", after "changed"']);
    expect(judgement.covered).toEqual([
      'entry_lines, key {"id":"a"}, column amount: before "100", after "999" (declared by 0018_fix)',
    ]);
  });

  it('fails a removal when the declaration allows only additions', () => {
    const after = book([{ id: 'a', amount: '100', note: 'x' }]);

    const judgement = judgeBooks(before, after, snapshots, [declare('0018_seed', only('entry_lines', { addRows: true }))]);

    expect(judgement.problems).toContain('entry_lines: row count before 2, after 1');
    expect(judgement.unused).toEqual(['0018_seed allows added rows in entry_lines, which did not happen']);
  });

  it('fails a difference in a table the declaration does not name', () => {
    const after = book([{ id: 'a', amount: '100', note: 'x' }]);

    const judgement = judgeBooks(before, after, snapshots, [declare('0018_prune', only('accounts', { removeRows: true }))]);

    expect(judgement.problems).toContain('entry_lines: row count before 2, after 1');
  });

  it('reports a declared change that did not happen and passes', () => {
    const judgement = judgeBooks(before, before, snapshots, [
      declare('0018_broad', only('entry_lines', { addRows: true, removeRows: true, changeColumns: ['amount', 'note'] })),
    ]);

    expect(judgement.problems).toEqual([]);
    expect(judgement.covered).toEqual([]);
    expect(judgement.unused).toEqual([
      '0018_broad allows added rows in entry_lines, which did not happen',
      '0018_broad allows removed rows in entry_lines, which did not happen',
      '0018_broad allows a change to column amount in entry_lines, which did not happen',
      '0018_broad allows a change to column note in entry_lines, which did not happen',
    ]);
  });

  it('combines the declarations of two pending migrations and names each that covered a difference', () => {
    const after = book([{ id: 'a', amount: '999', note: 'x' }]);

    const judgement = judgeBooks(before, after, snapshots, [
      declare('0018_prune', only('entry_lines', { removeRows: true })),
      declare('0019_fix', only('entry_lines', { changeColumns: ['amount'] })),
    ]);

    expect(judgement.problems).toEqual([]);
    expect(judgement.covered).toContain('entry_lines: row count before 2, after 1 (declared by 0018_prune)');
    expect(judgement.covered).toContain(
      'entry_lines, key {"id":"a"}, column amount: before "100", after "999" (declared by 0019_fix)',
    );
    expect(judgement.unused).toEqual([]);
  });

  it('names every declaration that allows the same difference', () => {
    const after = book([{ id: 'a', amount: '100', note: 'x' }]);

    const judgement = judgeBooks(before, after, snapshots, [
      declare('0018_a', only('entry_lines', { removeRows: true })),
      declare('0019_b', only('entry_lines', { removeRows: true })),
    ]);

    expect(judgement.covered).toContain('entry_lines: row count before 2, after 1 (declared by 0018_a, 0019_b)');
  });

  it('passes a new table holding rows that a declaration allows', () => {
    const fresh: Snapshots = { base: {}, head: columns('entry_lines', TYPES) };

    const judgement = judgeBooks({}, book([{ id: 'a' }]), fresh, [declare('0018_new', only('entry_lines', { addRows: true }))]);

    expect(judgement.problems).toEqual([]);
    expect(judgement.covered).toEqual([
      'entry_lines: new table holds 1 rows, none may exist after the migration (declared by 0018_new)',
    ]);
  });

  it('passes a row moved to another User only when the declaration names user_id', () => {
    const owned = (user: string): BookRecord => book([{ id: 'a', user_id: user }]);
    const typed = same('entry_lines', { id: 'uuid', user_id: 'uuid' });
    const moved = (column: string): readonly string[] =>
      judgeBooks(owned('ada'), owned('grace'), typed, [declare('0018_move', only('entry_lines', { changeColumns: [column] }))])
        .problems;

    expect(moved('amount')).toHaveLength(1);
    expect(moved('user_id')).toEqual([]);
  });

  it('never excuses a table missing from the record taken after the migration', () => {
    const judgement = judgeBooks(before, {}, snapshots, [
      declare('0018_all', only('entry_lines', { addRows: true, removeRows: true, changeColumns: ['amount'] })),
    ]);

    expect(judgement.problems).toEqual(['entry_lines: missing from the record taken after the migration']);
  });
});

describe('readDeclarations', () => {
  const journal = ['0017_a', '0018_b', '0019_c'];
  const file = (name: string, content: unknown): { file: string; text: string } => ({
    file: name,
    text: typeof content === 'string' ? content : JSON.stringify(content),
  });

  it('reads the declaration of each pending migration', () => {
    const declared = readDeclarations(
      [
        file('0018_b.json', { tables: { accounts: { removeRows: true } } }),
        file('0019_c.json', { tables: { entry_lines: { addRows: true, changeColumns: ['amount'] } } }),
      ],
      journal,
      ['0018_b', '0019_c'],
    );

    expect(declared.problems).toEqual([]);
    expect(declared.declarations).toEqual([
      { tag: '0018_b', changesBalances: false, tables: { accounts: { addRows: false, removeRows: true, changeColumns: [] } } },
      { tag: '0019_c', changesBalances: false, tables: { entry_lines: { addRows: true, removeRows: false, changeColumns: ['amount'] } } },
    ]);
  });

  it('reads changesBalances, which is false when the declaration does not state it', () => {
    const declared = readDeclarations(
      [
        file('0018_b.json', { tables: {}, changesBalances: true }),
        file('0019_c.json', { tables: {} }),
      ],
      journal,
      ['0018_b', '0019_c'],
    );

    expect(declared.declarations.map(({ tag, changesBalances }) => [tag, changesBalances])).toEqual([
      ['0018_b', true],
      ['0019_c', false],
    ]);
  });

  it.each(['yes', 1, null, {}])('fails a changesBalances that is not a boolean: %j', (value) => {
    const declared = readDeclarations([file('0018_b.json', { tables: {}, changesBalances: value })], journal, ['0018_b']);

    expect(declared.problems).toEqual(['0018_b: the declaration has a changesBalances that is not a boolean.']);
  });

  it('leaves the declaration of a migration that is already applied out', () => {
    const declared = readDeclarations([file('0017_a.json', { tables: {} })], journal, ['0018_b']);

    expect(declared).toEqual({ declarations: [], problems: [] });
  });

  it('fails a declaration whose tag the journal does not hold', () => {
    const declared = readDeclarations([file('0020_gone.json', { tables: {} })], journal, ['0018_b']);

    expect(declared.problems).toEqual(['0020_gone.json: the journal holds no migration tagged 0020_gone.']);
  });

  it('fails a file that is not named for a tag', () => {
    expect(readDeclarations([file('0018_b.txt', '{}')], journal, []).problems).toEqual([
      '0018_b.txt: a declaration file must be named <migration tag>.json.',
    ]);
  });

  it.each([
    ['not JSON', 'nope'],
    ['an array', '[]'],
    ['no tables', '{}'],
    ['an unknown top-level property', '{"tables":{},"note":1}'],
    ['a table that is not an object', '{"tables":{"a":true}}'],
    ['an unknown table property', '{"tables":{"a":{"addRow":true}}}'],
    ['an addRows that is not a boolean', '{"tables":{"a":{"addRows":"yes"}}}'],
    ['a removeRows that is not a boolean', '{"tables":{"a":{"removeRows":1}}}'],
    ['a changeColumns that is not a list of names', '{"tables":{"a":{"changeColumns":[1]}}}'],
    ['a changeColumns that is not a list', '{"tables":{"a":{"changeColumns":"amount"}}}'],
  ])('fails a declaration that is %s', (_name, text) => {
    const declared = readDeclarations([file('0018_b.json', text)], journal, ['0018_b']);

    expect(declared.declarations).toEqual([]);
    expect(declared.problems).toHaveLength(1);
    expect(declared.problems[0]).toMatch(/^0018_b: /);
  });
});
