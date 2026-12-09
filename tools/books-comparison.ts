import { isRecord } from './verify-e2e-liveness.ts';

export type Row = Readonly<Record<string, unknown>>;

export type TableRecord = {
  readonly primaryKey: readonly string[];
  readonly count: number;
  readonly rows: readonly Row[];
};

export type BookRecord = Readonly<Record<string, TableRecord>>;

export type SnapshotColumns = Readonly<Record<string, Readonly<Record<string, string>>>>;

export function columnsOf(snapshot: string): SnapshotColumns {
  const parsed: unknown = JSON.parse(snapshot);
  const tables = isRecord(parsed) ? parsed['tables'] : undefined;
  if (!isRecord(tables)) throw new Error('The snapshot has no tables.');
  const result: Record<string, Record<string, string>> = {};
  for (const table of Object.values(tables)) {
    if (!isRecord(table) || typeof table['name'] !== 'string' || !isRecord(table['columns'])) {
      throw new Error('The snapshot holds a table without a name or columns.');
    }
    const columns: Record<string, string> = {};
    for (const column of Object.values(table['columns'])) {
      if (!isRecord(column) || typeof column['name'] !== 'string' || typeof column['type'] !== 'string') {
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
  if (isRecord(value)) {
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

export type TableDeclaration = {
  readonly addRows: boolean;
  readonly removeRows: boolean;
  readonly changeColumns: readonly string[];
};

export type Declaration = {
  readonly tag: string;
  readonly changesBalances: boolean;
  readonly tables: Readonly<Record<string, TableDeclaration>>;
};

export type Judgement = {
  readonly problems: readonly string[];
  readonly covered: readonly string[];
  readonly unused: readonly string[];
};

type Need =
  | { readonly kind: 'add' }
  | { readonly kind: 'remove' }
  | { readonly kind: 'change'; readonly column: string }
  | { readonly kind: 'none' };

type Finding = {
  readonly table: string;
  readonly need: Need;
  readonly text: string;
};

const allows = (declaration: TableDeclaration | undefined, need: Need): boolean => {
  if (declaration === undefined) return false;
  if (need.kind === 'add') return declaration.addRows;
  if (need.kind === 'remove') return declaration.removeRows;
  if (need.kind === 'change') return declaration.changeColumns.includes(need.column);
  return false;
};

function compareRows(
  table: string,
  before: TableRecord,
  after: TableRecord,
  unchanged: ReadonlySet<string>,
): readonly Finding[] {
  const kept = byKey(after.rows, before.primaryKey);
  const present = byKey(before.rows, before.primaryKey);
  const findings: Finding[] = [];
  const absent = (key: string, row: Row, side: 'removed' | 'added'): Finding[] =>
    [...unchanged].map((column) => ({
      table,
      need: { kind: side === 'removed' ? 'remove' : 'add' },
      text:
        side === 'removed'
          ? `${table}, key ${key}, column ${column}: before ${canonical(row[column])}, after absent`
          : `${table}, key ${key}, column ${column}: before absent, after ${canonical(row[column])}`,
    }));
  for (const [key, row] of present) {
    const counterpart = kept.get(key);
    if (counterpart === undefined) {
      findings.push(...absent(key, row, 'removed'));
      continue;
    }
    for (const column of unchanged) {
      if (canonical(row[column]) !== canonical(counterpart[column])) {
        findings.push({
          table,
          need: { kind: 'change', column },
          text: `${table}, key ${key}, column ${column}: before ${canonical(row[column])}, after ${canonical(counterpart[column])}`,
        });
      }
    }
  }
  for (const [key, row] of kept) {
    if (!present.has(key)) findings.push(...absent(key, row, 'added'));
  }
  return findings;
}

function compareTable(
  table: string,
  before: TableRecord,
  after: TableRecord | undefined,
  unchanged: ReadonlySet<string>,
): readonly Finding[] {
  if (after === undefined) {
    return [{ table, need: { kind: 'none' }, text: `${table}: missing from the record taken after the migration` }];
  }
  const counted: readonly Finding[] =
    before.count === after.count
      ? []
      : [
          {
            table,
            need: { kind: after.count > before.count ? 'add' : 'remove' },
            text: `${table}: row count before ${String(before.count)}, after ${String(after.count)}`,
          },
        ];
  const pairable =
    before.primaryKey.length > 0 &&
    sameKey(before.primaryKey, after.primaryKey) &&
    before.primaryKey.every((column) => unchanged.has(column));
  return pairable ? [...counted, ...compareRows(table, before, after, unchanged)] : counted;
}

function newTables(after: BookRecord, snapshots: Snapshots): readonly Finding[] {
  return Object.keys(after)
    .toSorted()
    .flatMap((table): Finding[] => {
      const record = after[table];
      const isNew = snapshots.base[table] === undefined && snapshots.head[table] !== undefined;
      return isNew && record !== undefined && record.count > 0
        ? [
            {
              table,
              need: { kind: 'add' },
              text: `${table}: new table holds ${String(record.count)} rows, none may exist after the migration`,
            },
          ]
        : [];
    });
}

function findingsOf(before: BookRecord, after: BookRecord, snapshots: Snapshots): readonly Finding[] {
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

const allowancesOf = (declaration: TableDeclaration): readonly Need[] => [
  ...(declaration.addRows ? [{ kind: 'add' } as const] : []),
  ...(declaration.removeRows ? [{ kind: 'remove' } as const] : []),
  ...declaration.changeColumns.map((column) => ({ kind: 'change', column }) as const),
];

const describeNeed = (need: Need): string => {
  if (need.kind === 'change') return `a change to column ${need.column}`;
  return need.kind === 'add' ? 'added rows' : 'removed rows';
};

const usage = (tag: string, table: string, need: Need): string =>
  JSON.stringify([tag, table, need.kind, need.kind === 'change' ? need.column : '']);

export function judgeBooks(
  before: BookRecord,
  after: BookRecord,
  snapshots: Snapshots,
  declarations: readonly Declaration[],
): Judgement {
  const problems: string[] = [];
  const covered: string[] = [];
  const used = new Set<string>();
  for (const finding of findingsOf(before, after, snapshots)) {
    const by = declarations.filter((declaration) => allows(declaration.tables[finding.table], finding.need));
    if (by.length === 0) {
      problems.push(finding.text);
      continue;
    }
    covered.push(`${finding.text} (declared by ${by.map((declaration) => declaration.tag).join(', ')})`);
    for (const { tag } of by) used.add(usage(tag, finding.table, finding.need));
  }
  const unused = declarations.flatMap((declaration) =>
    Object.entries(declaration.tables)
      .toSorted(([left], [right]) => left.localeCompare(right))
      .flatMap(([table, allowed]) =>
        allowancesOf(allowed)
          .filter((need) => !used.has(usage(declaration.tag, table, need)))
          .map((need) => `${declaration.tag} allows ${describeNeed(need)} in ${table}, which did not happen`),
      ),
  );
  return { problems, covered, unused };
}

const isStringList = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const DECLARATION_PROPERTIES = ['tables', 'changesBalances'];

const TABLE_PROPERTIES = ['addRows', 'removeRows', 'changeColumns'];

function tableDeclarationOf(value: unknown): TableDeclaration | string {
  if (!isRecord(value)) return 'is not an object';
  const unknown = Object.keys(value).find((key) => !TABLE_PROPERTIES.includes(key));
  if (unknown !== undefined) return `has the unknown property ${unknown}`;
  const { addRows = false, removeRows = false, changeColumns = [] } = value;
  if (typeof addRows !== 'boolean') return 'has an addRows that is not a boolean';
  if (typeof removeRows !== 'boolean') return 'has a removeRows that is not a boolean';
  if (!isStringList(changeColumns)) return 'has a changeColumns that is not a list of column names';
  return { addRows, removeRows, changeColumns };
}

export function parseDeclaration(tag: string, text: string): Declaration {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`${tag}: the declaration is not valid JSON.`);
  }
  if (!isRecord(parsed) || Object.keys(parsed).some((key) => !DECLARATION_PROPERTIES.includes(key))) {
    throw new Error(`${tag}: the declaration must be an object holding only "tables" and "changesBalances".`);
  }
  const changesBalances = 'changesBalances' in parsed ? parsed['changesBalances'] : false;
  if (typeof changesBalances !== 'boolean') {
    throw new Error(`${tag}: the declaration has a changesBalances that is not a boolean.`);
  }
  const tables = parsed['tables'];
  if (!isRecord(tables)) throw new Error(`${tag}: the declaration has no "tables" object.`);
  const result: Record<string, TableDeclaration> = {};
  for (const [name, value] of Object.entries(tables)) {
    const table = tableDeclarationOf(value);
    if (typeof table === 'string') throw new Error(`${tag}: table ${name} ${table}.`);
    result[name] = table;
  }
  return { tag, changesBalances, tables: result };
}

export type DeclarationFile = {
  readonly file: string;
  readonly text: string;
};

export type Declared = {
  readonly declarations: readonly Declaration[];
  readonly problems: readonly string[];
};

export function readDeclarations(
  files: readonly DeclarationFile[],
  journalTags: readonly string[],
  pendingTags: readonly string[],
): Declared {
  const declarations: Declaration[] = [];
  const problems: string[] = [];
  for (const { file, text } of files) {
    if (!file.endsWith('.json')) {
      problems.push(`${file}: a declaration file must be named <migration tag>.json.`);
      continue;
    }
    const tag = file.slice(0, -'.json'.length);
    if (!journalTags.includes(tag)) {
      problems.push(`${file}: the journal holds no migration tagged ${tag}.`);
      continue;
    }
    try {
      const declaration = parseDeclaration(tag, text);
      if (pendingTags.includes(tag)) declarations.push(declaration);
    } catch (error) {
      problems.push(error instanceof Error ? error.message : String(error));
    }
  }
  return { declarations, problems };
}
