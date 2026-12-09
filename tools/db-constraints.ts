import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { CATALOG_QUERY, compareConstraintSets, parseConstraintSet, type ConstraintSet } from './constraints-comparison.ts';
import { runGate } from './gates/run-gate.ts';
import { DB_PACKAGE, IMAGE, migrateFolder } from './integration/postgres-container.ts';

const MIGRATED = 'constraints_migrated';
const PUSHED = 'constraints_pushed';

const HAND_WRITTEN = path.join(DB_PACKAGE, 'src', 'hand-written-constraints.sql');

const SCHEMA = path.join(DB_PACKAGE, 'src', 'schema.ts');
const DRIZZLE_KIT = path.join(DB_PACKAGE, 'node_modules', 'drizzle-kit', 'bin.cjs');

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

async function psql(started: StartedPostgreSqlContainer, database: string, sql: string): Promise<string> {
  const result = await started.exec(['psql', '-U', started.getUsername(), '-d', database, '-At', '-v', 'ON_ERROR_STOP=1', '-c', sql]);
  if (result.exitCode !== 0) throw new Error(result.output);
  return result.output.trim();
}

const detailOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

async function step<T>(name: string, work: () => Promise<T> | T): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof StepFailure) throw error;
    throw new StepFailure(name, detailOf(error));
  }
}

function push(databaseUrl: string, scratch: string): void {
  const config = path.join(scratch, 'push.config.mjs');
  writeFileSync(
    config,
    `export default ${JSON.stringify({ dialect: 'postgresql', schema: SCHEMA, dbCredentials: { url: databaseUrl } })};\n`,
  );
  const result = runGate(process.execPath, [DRIZZLE_KIT, 'push', '--config', config, '--force'], DB_PACKAGE);
  if (result.status !== 0) throw new Error(`${result.stdout}${result.stderr}`);
}

async function read(started: StartedPostgreSqlContainer, database: string): Promise<ConstraintSet> {
  return parseConstraintSet(await psql(started, database, CATALOG_QUERY));
}

export async function checkConstraints(migrations: string): Promise<readonly string[]> {
  const scratch = mkdtempSync(path.join(tmpdir(), 'credebi-constraints-'));
  let started: StartedPostgreSqlContainer | undefined;
  try {
    started = await step('postgres', () => new PostgreSqlContainer(IMAGE).start());
    const container = started;
    await step('database creation', async () => {
      await psql(container, container.getDatabase(), `create database ${MIGRATED}`);
      await psql(container, container.getDatabase(), `create database ${PUSHED}`);
    });
    await step('migration', () => {
      const result = migrateFolder(urlOf(container, MIGRATED), migrations, scratch);
      if (result.status !== 0) throw new Error(`${result.stdout}${result.stderr}`);
    });
    await step('push', () => {
      push(urlOf(container, PUSHED), scratch);
    });
    await step('hand-written constraints', async () => {
      const statements = readFileSync(HAND_WRITTEN, 'utf8')
        .split('--> statement-breakpoint')
        .map((statement) => statement.trim())
        .filter((statement) => statement !== '');
      for (const statement of statements) await psql(container, PUSHED, statement);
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
    options: { migrations: { type: 'string', default: path.join(DB_PACKAGE, 'drizzle') } },
  });
  const migrations = path.resolve(values.migrations);
  try {
    const problems = await checkConstraints(migrations);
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
