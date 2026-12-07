import type { BookRecord, TableRecord } from './books-comparison.ts';

export type Query = (sql: string) => Promise<string>;

const TABLES = `
select coalesce(jsonb_agg(jsonb_build_object(
  'name', t.table_name,
  'primaryKey', coalesce((
    select jsonb_agg(k.column_name order by k.ordinal_position)
    from information_schema.table_constraints c
    join information_schema.key_column_usage k
      on k.constraint_schema = c.constraint_schema
     and k.constraint_name = c.constraint_name
     and k.table_name = c.table_name
    where c.constraint_type = 'PRIMARY KEY'
      and c.table_schema = t.table_schema
      and c.table_name = t.table_name
  ), '[]'::jsonb)
) order by t.table_name), '[]'::jsonb)
from information_schema.tables t
where t.table_schema = 'public' and t.table_type = 'BASE TABLE'`;

const asBase64 = (sql: string): string =>
  `select encode(convert_to((${sql.trim()})::text, 'UTF8'), 'base64')`;

const decoded = (output: string): string =>
  Buffer.from(output.replaceAll(/\s/g, ''), 'base64').toString('utf8');

const quote = (identifier: string): string => `"${identifier.replaceAll('"', '""')}"`;

const contentsOf = (table: string): string => `
select jsonb_build_object(
  'count', count(*),
  'rows', coalesce(jsonb_agg((
    select jsonb_object_agg(
      e.key,
      case when jsonb_typeof(e.value) = 'number' then to_jsonb(e.value::text) else e.value end
    )
    from jsonb_each(to_jsonb(r)) e
  )), '[]'::jsonb)
)
from public.${quote(table)} r`;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

function tablesOf(output: string): readonly { readonly name: string; readonly primaryKey: readonly string[] }[] {
  const parsed: unknown = JSON.parse(output);
  if (!Array.isArray(parsed)) throw new Error('The list of tables is not an array.');
  return parsed.map((entry: unknown) => {
    if (!isObject(entry) || typeof entry['name'] !== 'string' || !isStrings(entry['primaryKey'])) {
      throw new Error('A table in the list has no name or primary key.');
    }
    return { name: entry['name'], primaryKey: entry['primaryKey'] };
  });
}

function contentsFrom(table: string, primaryKey: readonly string[], output: string): TableRecord {
  const parsed: unknown = JSON.parse(output);
  const rows = isObject(parsed) ? parsed['rows'] : undefined;
  const count = isObject(parsed) ? parsed['count'] : undefined;
  if (typeof count !== 'number' || !Array.isArray(rows) || !rows.every(isObject)) {
    throw new Error(`The contents of ${table} are not a count and rows.`);
  }
  return { primaryKey, count, rows };
}

export async function takeRecord(query: Query): Promise<BookRecord> {
  const record: Record<string, TableRecord> = {};
  for (const { name, primaryKey } of tablesOf(decoded(await query(asBase64(TABLES))))) {
    record[name] = contentsFrom(name, primaryKey, decoded(await query(asBase64(contentsOf(name)))));
  }
  return record;
}
