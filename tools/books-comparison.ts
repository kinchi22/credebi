export type Row = Readonly<Record<string, unknown>>;

export type TableRecord = {
  readonly primaryKey: readonly string[];
  readonly count: number;
  readonly rows: readonly Row[];
};

export type BookRecord = Readonly<Record<string, TableRecord>>;

export type SnapshotColumns = Readonly<Record<string, Readonly<Record<string, string>>>>;

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function columnsOf(snapshot: string): SnapshotColumns {
  const parsed: unknown = JSON.parse(snapshot);
  const tables = isObject(parsed) ? parsed['tables'] : undefined;
  if (!isObject(tables)) throw new Error('The snapshot has no tables.');
  const result: Record<string, Record<string, string>> = {};
  for (const table of Object.values(tables)) {
    if (!isObject(table) || typeof table['name'] !== 'string' || !isObject(table['columns'])) {
      throw new Error('The snapshot holds a table without a name or columns.');
    }
    const columns: Record<string, string> = {};
    for (const column of Object.values(table['columns'])) {
      if (!isObject(column) || typeof column['name'] !== 'string' || typeof column['type'] !== 'string') {
        throw new Error(`The snapshot holds a column of ${table['name']} without a name or type.`);
      }
      columns[column['name']] = column['type'];
    }
    result[table['name']] = columns;
  }
  return result;
}

export type Snapshots = {
  readonly base: SnapshotColumns;
  readonly head: SnapshotColumns;
};

const unchangedColumns = (snapshots: Snapshots, table: string): ReadonlySet<string> | undefined => {
  const base = snapshots.base[table];
  const head = snapshots.head[table];
  if (base === undefined || head === undefined) return undefined;
  return new Set(Object.keys(base).filter((column) => head[column] === base[column]));
};

const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (isObject(value)) {
    return `{${Object.keys(value)
      .toSorted()
      .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
      .join(',')}}`;
  }
  return value === undefined ? 'undefined' : JSON.stringify(value);
};

const keyOf = (row: Row, primaryKey: readonly string[]): string =>
  canonical(Object.fromEntries(primaryKey.map((column) => [column, row[column]])));

const byKey = (rows: readonly Row[], primaryKey: readonly string[]): ReadonlyMap<string, Row> =>
  new Map(rows.map((row) => [keyOf(row, primaryKey), row]));

const sameKey = (before: readonly string[], after: readonly string[]): boolean =>
  before.length === after.length && before.every((column, at) => column === after[at]);

function compareRows(
  table: string,
  before: TableRecord,
  after: TableRecord,
  unchanged: ReadonlySet<string>,
): readonly string[] {
  const kept = byKey(after.rows, before.primaryKey);
  const present = byKey(before.rows, before.primaryKey);
  const problems: string[] = [];
  const absent = (key: string, row: Row, side: 'removed' | 'added'): string[] =>
    [...unchanged].map((column) =>
      side === 'removed'
        ? `${table}, key ${key}, column ${column}: before ${canonical(row[column])}, after absent`
        : `${table}, key ${key}, column ${column}: before absent, after ${canonical(row[column])}`,
    );
  for (const [key, row] of present) {
    const counterpart = kept.get(key);
    if (counterpart === undefined) {
      problems.push(...absent(key, row, 'removed'));
      continue;
    }
    for (const column of unchanged) {
      if (canonical(row[column]) !== canonical(counterpart[column])) {
        problems.push(
          `${table}, key ${key}, column ${column}: before ${canonical(row[column])}, after ${canonical(counterpart[column])}`,
        );
      }
    }
  }
  for (const [key, row] of kept) {
    if (!present.has(key)) problems.push(...absent(key, row, 'added'));
  }
  return problems;
}

function compareTable(
  table: string,
  before: TableRecord,
  after: TableRecord | undefined,
  unchanged: ReadonlySet<string>,
): readonly string[] {
  if (after === undefined) return [`${table}: missing from the record taken after the migration`];
  const problems =
    before.count === after.count
      ? []
      : [`${table}: row count before ${String(before.count)}, after ${String(after.count)}`];
  const pairable =
    before.primaryKey.length > 0 &&
    sameKey(before.primaryKey, after.primaryKey) &&
    before.primaryKey.every((column) => unchanged.has(column));
  return pairable ? [...problems, ...compareRows(table, before, after, unchanged)] : problems;
}

function newTables(after: BookRecord, snapshots: Snapshots): readonly string[] {
  return Object.keys(after)
    .toSorted()
    .flatMap((table) => {
      const record = after[table];
      const isNew = snapshots.base[table] === undefined && snapshots.head[table] !== undefined;
      return isNew && record !== undefined && record.count > 0
        ? [`${table}: new table holds ${String(record.count)} rows, none may exist after the migration`]
        : [];
    });
}

export function compareBooks(before: BookRecord, after: BookRecord, snapshots: Snapshots): readonly string[] {
  const kept = Object.keys(before)
    .toSorted()
    .flatMap((table) => {
      const unchanged = unchangedColumns(snapshots, table);
      const record = before[table];
      return unchanged === undefined || record === undefined
        ? []
        : compareTable(table, record, after[table], unchanged);
    });
  return [...kept, ...newTables(after, snapshots)];
}
