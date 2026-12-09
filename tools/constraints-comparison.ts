export type ConstraintKind = 'primary key' | 'foreign key' | 'unique' | 'check' | 'exclusion' | 'not null' | 'constraint trigger';

export type TableConstraint = {
  readonly table: string;
  readonly name: string;
  readonly kind: ConstraintKind;
  readonly definition: string;
  readonly valid: boolean;
};

export type TableColumn = {
  readonly table: string;
  readonly column: string;
  readonly notNull: boolean;
};

export type TableIndex = {
  readonly table: string;
  readonly name: string;
  readonly definition: string;
  readonly valid: boolean;
};

export type ConstraintSet = {
  readonly constraints: readonly TableConstraint[];
  readonly columns: readonly TableColumn[];
  readonly indexes: readonly TableIndex[];
};

type Named = {
  readonly table: string;
  readonly name: string;
  readonly definition: string;
  readonly valid: boolean;
};

const keyed = <T>(items: readonly T[], key: (item: T) => string): ReadonlyMap<string, T> =>
  new Map(items.map((item) => [key(item), item]));

function compareNamed<T extends Named>(
  label: (item: T) => string,
  migrated: readonly T[],
  declared: readonly T[],
): readonly string[] {
  const key = (item: T): string => `${item.table}\u0000${item.name}`;
  const have = keyed(migrated, key);
  const want = keyed(declared, key);
  const problems: string[] = [];
  for (const [id, expected] of want) {
    const found = have.get(id);
    if (found === undefined) {
      problems.push(
        `${expected.table}: ${label(expected)} "${expected.name}" is missing from the migrations; schema.ts declares ${expected.definition}`,
      );
      continue;
    }
    if (found.definition !== expected.definition) {
      problems.push(
        `${expected.table}: ${label(expected)} "${expected.name}" is defined differently; the migrations give ${found.definition}, schema.ts declares ${expected.definition}`,
      );
    }
    if (!found.valid) {
      problems.push(`${expected.table}: ${label(expected)} "${expected.name}" is not valid in the migrated database`);
    }
  }
  for (const [id, found] of have) {
    if (!want.has(id)) {
      problems.push(
        `${found.table}: ${label(found)} "${found.name}" is not declared by schema.ts; the migrations create ${found.definition}`,
      );
    }
  }
  return problems;
}

function compareColumns(migrated: readonly TableColumn[], declared: readonly TableColumn[]): readonly string[] {
  const key = (item: TableColumn): string => `${item.table}\u0000${item.column}`;
  const have = keyed(migrated, key);
  const want = keyed(declared, key);
  const problems: string[] = [];
  for (const expected of declared) {
    const found = have.get(key(expected));
    if (found === undefined) {
      problems.push(`${expected.table}: column "${expected.column}" is missing from the migrations`);
    } else if (expected.notNull && !found.notNull) {
      problems.push(`${expected.table}: column "${expected.column}" lost NOT NULL in the migrations`);
    } else if (!expected.notNull && found.notNull) {
      problems.push(
        `${expected.table}: column "${expected.column}" is NOT NULL in the migrations but nullable in schema.ts`,
      );
    }
  }
  for (const found of migrated) {
    if (!want.has(key(found))) {
      problems.push(`${found.table}: column "${found.column}" is not declared by schema.ts`);
    }
  }
  return problems;
}

export function compareConstraintSets(migrated: ConstraintSet, declared: ConstraintSet): readonly string[] {
  return [
    ...compareNamed<TableConstraint>((item) => item.kind, migrated.constraints, declared.constraints),
    ...compareColumns(migrated.columns, declared.columns),
    ...compareNamed<TableIndex>(() => 'index', migrated.indexes, declared.indexes),
  ];
}

export function parseConstraintSet(text: string): ConstraintSet {
  const parsed: unknown = JSON.parse(text);
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    !('constraints' in parsed) ||
    !('columns' in parsed) ||
    !('indexes' in parsed) ||
    !Array.isArray(parsed.constraints) ||
    !Array.isArray(parsed.columns) ||
    !Array.isArray(parsed.indexes)
  ) {
    throw new Error(`The catalog read did not return a constraint set: ${text.slice(0, 500)}`);
  }
  return { constraints: parsed.constraints, columns: parsed.columns, indexes: parsed.indexes };
}
