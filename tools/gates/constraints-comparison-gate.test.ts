import { describe, expect, it } from 'vitest';
import {
  compareConstraintSets,
  parseConstraintSet,
  type ConstraintSet,
  type TableConstraint,
} from '../constraints-comparison';

const fk = (overrides: Partial<TableConstraint> = {}): TableConstraint => ({
  table: 'entry_lines',
  name: 'entry_lines_entry_id_entries_id_fk',
  kind: 'foreign key',
  definition: 'FOREIGN KEY (entry_id) REFERENCES entries(id) ON DELETE CASCADE',
  valid: true,
  ...overrides,
});

const unique = (overrides: Partial<TableConstraint> = {}): TableConstraint => ({
  table: 'users',
  name: 'users_email_unique',
  kind: 'unique',
  definition: 'UNIQUE (email)',
  valid: true,
  ...overrides,
});

const check = (): TableConstraint => ({
  table: 'entry_lines',
  name: 'entry_lines_amount_check',
  kind: 'check',
  definition: 'CHECK ((amount > 0))',
  valid: true,
});

const primary = (): TableConstraint => ({
  table: 'entries',
  name: 'entries_pkey',
  kind: 'primary key',
  definition: 'PRIMARY KEY (id)',
  valid: true,
});

const index = (overrides: { definition?: string; valid?: boolean } = {}) => ({
  table: 'entries',
  name: 'entries_user_id_idx',
  definition: 'CREATE INDEX entries_user_id_idx ON public.entries USING btree (user_id)',
  valid: true,
  ...overrides,
});

const set = (overrides: Partial<ConstraintSet> = {}): ConstraintSet => ({
  constraints: [primary(), fk(), unique(), check()],
  columns: [
    { table: 'entries', column: 'id', notNull: true },
    { table: 'entries', column: 'title', notNull: false },
  ],
  indexes: [index()],
  ...overrides,
});

describe('compareConstraintSets', () => {
  it('passes equal sets', () => {
    expect(compareConstraintSets(set(), set())).toEqual([]);
  });

  it('is not troubled by the order of either set', () => {
    const reversed = set({ constraints: [check(), unique(), fk(), primary()] });
    expect(compareConstraintSets(reversed, set())).toEqual([]);
  });

  it('names a foreign key the migrations lack', () => {
    const migrated = set({ constraints: [primary(), unique(), check()] });
    expect(compareConstraintSets(migrated, set())).toEqual([
      'entry_lines: foreign key "entry_lines_entry_id_entries_id_fk" is missing from the migrations; schema.ts declares FOREIGN KEY (entry_id) REFERENCES entries(id) ON DELETE CASCADE',
    ]);
  });

  it('names a changed referential action with both definitions', () => {
    const migrated = set({
      constraints: [
        primary(),
        fk({ definition: 'FOREIGN KEY (entry_id) REFERENCES entries(id) ON DELETE RESTRICT' }),
        unique(),
        check(),
      ],
    });
    expect(compareConstraintSets(migrated, set())).toEqual([
      'entry_lines: foreign key "entry_lines_entry_id_entries_id_fk" is defined differently; the migrations give FOREIGN KEY (entry_id) REFERENCES entries(id) ON DELETE RESTRICT, schema.ts declares FOREIGN KEY (entry_id) REFERENCES entries(id) ON DELETE CASCADE',
    ]);
  });

  it('names a missing primary key, unique and check constraint', () => {
    const migrated = set({ constraints: [fk()] });
    expect(compareConstraintSets(migrated, set())).toEqual([
      'entries: primary key "entries_pkey" is missing from the migrations; schema.ts declares PRIMARY KEY (id)',
      'users: unique "users_email_unique" is missing from the migrations; schema.ts declares UNIQUE (email)',
      'entry_lines: check "entry_lines_amount_check" is missing from the migrations; schema.ts declares CHECK ((amount > 0))',
    ]);
  });

  it('names a constraint the migrations add that schema.ts does not declare', () => {
    const extra = unique({ name: 'users_name_unique', definition: 'UNIQUE (name)' });
    const migrated = set({ constraints: [primary(), fk(), unique(), check(), extra] });
    expect(compareConstraintSets(migrated, set())).toEqual([
      'users: unique "users_name_unique" is not declared by schema.ts; the migrations create UNIQUE (name)',
    ]);
  });

  it('names a constraint that is not valid', () => {
    const migrated = set({ constraints: [primary(), fk({ valid: false }), unique(), check()] });
    expect(compareConstraintSets(migrated, set())).toEqual([
      'entry_lines: foreign key "entry_lines_entry_id_entries_id_fk" is not valid in the migrated database',
    ]);
  });

  it('names a NOT NULL constraint added NOT VALID', () => {
    const notNull = (valid: boolean): TableConstraint => ({
      table: 'entries',
      name: 'entries_id_not_null',
      kind: 'not null',
      definition: valid ? 'NOT NULL id' : 'NOT NULL id NOT VALID',
      valid,
    });
    const declared = set({ constraints: [...set().constraints, notNull(true)] });
    const migrated = set({ constraints: [...set().constraints, notNull(false)] });
    expect(compareConstraintSets(migrated, declared)).toEqual([
      'entries: not null "entries_id_not_null" is defined differently; the migrations give NOT NULL id NOT VALID, schema.ts declares NOT NULL id',
      'entries: not null "entries_id_not_null" is not valid in the migrated database',
    ]);
  });

  it('names a column that lost NOT NULL', () => {
    const migrated = set({
      columns: [
        { table: 'entries', column: 'id', notNull: false },
        { table: 'entries', column: 'title', notNull: false },
      ],
    });
    expect(compareConstraintSets(migrated, set())).toEqual(['entries: column "id" lost NOT NULL in the migrations']);
  });

  it('names a column that gained NOT NULL, one that is missing and one that is extra', () => {
    const migrated = set({
      columns: [
        { table: 'entries', column: 'title', notNull: true },
        { table: 'entries', column: 'extra', notNull: false },
      ],
    });
    expect(compareConstraintSets(migrated, set())).toEqual([
      'entries: column "id" is missing from the migrations',
      'entries: column "title" is NOT NULL in the migrations but nullable in schema.ts',
      'entries: column "extra" is not declared by schema.ts',
    ]);
  });

  it('names a missing index', () => {
    expect(compareConstraintSets(set({ indexes: [] }), set())).toEqual([
      'entries: index "entries_user_id_idx" is missing from the migrations; schema.ts declares CREATE INDEX entries_user_id_idx ON public.entries USING btree (user_id)',
    ]);
  });

  it('names an extra index', () => {
    expect(compareConstraintSets(set(), set({ indexes: [] }))).toEqual([
      'entries: index "entries_user_id_idx" is not declared by schema.ts; the migrations create CREATE INDEX entries_user_id_idx ON public.entries USING btree (user_id)',
    ]);
  });

  it('names a redefined index and an invalid one', () => {
    const redefined = index({ definition: 'CREATE UNIQUE INDEX entries_user_id_idx ON public.entries USING btree (user_id)' });
    expect(compareConstraintSets(set({ indexes: [redefined] }), set())).toEqual([
      'entries: index "entries_user_id_idx" is defined differently; the migrations give CREATE UNIQUE INDEX entries_user_id_idx ON public.entries USING btree (user_id), schema.ts declares CREATE INDEX entries_user_id_idx ON public.entries USING btree (user_id)',
    ]);
    expect(compareConstraintSets(set({ indexes: [index({ valid: false })] }), set())).toEqual([
      'entries: index "entries_user_id_idx" is not valid in the migrated database',
    ]);
  });
});

describe('parseConstraintSet', () => {
  it('reads what the catalog query returns', () => {
    expect(parseConstraintSet(JSON.stringify(set()))).toEqual(set());
  });

  it('refuses anything that is not a constraint set', () => {
    expect(() => parseConstraintSet('{"constraints":[]}')).toThrow(/did not return a constraint set/);
    expect(() => parseConstraintSet('null')).toThrow(/did not return a constraint set/);
  });
});
