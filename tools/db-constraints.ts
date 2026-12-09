import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { compareConstraintSets, parseConstraintSet, type ConstraintSet } from './constraints-comparison.ts';
import { DB_PACKAGE, IMAGE, migrateFolder, pushSchema, queryOf, withExtras } from './integration/postgres-container.ts';

const MIGRATED = 'constraints_migrated';
const PUSHED = 'constraints_pushed';

const HAND_WRITTEN = path.join(DB_PACKAGE, 'src', 'hand-written-constraints.sql');

const SCHEMA = path.join(DB_PACKAGE, 'src', 'schema.ts');

const CATALOG_QUERY = `
select json_build_object(
  'constraints', (
    select coalesce(json_agg(json_build_object(
      'table', t.relname,
      'name', c.conname,
      'kind', case c.contype
        when 'p' then 'primary key' when 'f' then 'foreign key' when 'u' then 'unique'
        when 'c' then 'check' when 'x' then 'exclusion' when 'n' then 'not null' else 'constraint trigger' end,
      'definition', pg_get_constraintdef(c.oid),
      'valid', c.convalidated) order by t.relname, c.conname), '[]'::json)
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'),
  'columns', (
    select coalesce(json_agg(json_build_object(
      'table', t.relname, 'column', a.attname, 'notNull', a.attnotnull)
      order by t.relname, a.attname), '[]'::json)
    from pg_attribute a
    join pg_class t on t.oid = a.attrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public' and t.relkind = 'r' and a.attnum > 0 and not a.attisdropped),
  'indexes', (
    select coalesce(json_agg(json_build_object(
      'table', t.relname,
      'name', ic.relname,
      'definition', pg_get_indexdef(i.indexrelid),
      'valid', i.indisvalid) order by t.relname, ic.relname), '[]'::json)
    from pg_index i
    join pg_class ic on ic.oid = i.indexrelid
    join pg_class t on t.oid = i.indrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and not exists (
        select 1 from pg_constraint k
        where k.conindid = i.indexrelid and k.contype in ('p', 'u', 'x')))
)`;


class StepFailure extends Error {
  readonly step: string;

  constructor(step: string, detail: string) {
    super(detail);
    this.step = step;
  }
}

const urlOf = (started: StartedPostgreSqlContainer, database: string): string => {
  const url = new URL(started.getConnectionUri());
  url.pathname = `/${database}`;
  return url.toString();
};

const detailOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

async function step<T>(name: string, work: () => Promise<T> | T): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof StepFailure) throw error;
    throw new StepFailure(name, detailOf(error));
  }
}

async function read(started: StartedPostgreSqlContainer, database: string): Promise<ConstraintSet> {
  return parseConstraintSet(await queryOf(started, database)(CATALOG_QUERY));
}

export async function checkConstraints(migrations: string, extra: readonly string[]): Promise<readonly string[]> {
  const scratch = mkdtempSync(path.join(tmpdir(), 'credebi-constraints-'));
  let started: StartedPostgreSqlContainer | undefined;
  try {
    started = await step('postgres', () => new PostgreSqlContainer(IMAGE).start());
    const container = started;
    await step('database creation', async () => {
      const admin = queryOf(container);
      await admin(`create database ${MIGRATED}`);
      await admin(`create database ${PUSHED}`);
    });
    await step('migration', () => {
      const folder = extra.length === 0 ? migrations : withExtras(migrations, extra, scratch);
      const result = migrateFolder(urlOf(container, MIGRATED), folder, scratch);
      if (result.status !== 0) throw new Error(`${result.stdout}${result.stderr}`);
    });
    await step('push', () => {
      const result = pushSchema(urlOf(container, PUSHED), SCHEMA, scratch);
      if (result.status !== 0) throw new Error(`${result.stdout}${result.stderr}`);
    });
    await step('hand-written constraints', async () => {
      const statements = readFileSync(HAND_WRITTEN, 'utf8')
        .split('--> statement-breakpoint')
        .map((statement) => statement.trim())
        .filter((statement) => statement !== '');
      for (const statement of statements) await queryOf(container, PUSHED)(statement);
    });
    const migrated = await step('catalog read of the migrated database', () => read(container, MIGRATED));
    const declared = await step('catalog read of the pushed database', () => read(container, PUSHED));
    return compareConstraintSets(migrated, declared);
  } finally {
    await started?.stop();
    rmSync(scratch, { recursive: true, force: true });
  }
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      migrations: { type: 'string', default: path.join(DB_PACKAGE, 'drizzle') },
      'extra-migration': { type: 'string', multiple: true, default: [] },
    },
  });
  const migrations = path.resolve(values.migrations);
  try {
    const problems = await checkConstraints(migrations, values['extra-migration']);
    if (problems.length === 0) {
      console.log(`db:constraints: the migrations in ${migrations} create the constraint set schema.ts declares.`);
      return 0;
    }
    console.error(`db:constraints: the migrations in ${migrations} differ from schema.ts.\n`);
    for (const problem of problems) console.error(`  ${problem}`);
    return 1;
  } catch (error) {
    if (error instanceof StepFailure) {
      console.error(`db:constraints could not run: the ${error.step} step failed.\n${error.message}`);
    } else {
      console.error(`db:constraints could not run.\n${detailOf(error)}`);
    }
    return 2;
  }
}

if (import.meta.main) process.exitCode = await main();
