import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { journalUpTo } from '../upgrade-report.ts';
import { runGate, type GateRun } from '../gates/run-gate.ts';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';

export const IMAGE = 'postgres:18-alpine';

export const JOURNAL = 'meta/_journal.json';

export const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
export const DB_PACKAGE = path.join(REPO_ROOT, 'packages', 'db');

type ExecResult = Awaited<ReturnType<StartedPostgreSqlContainer['exec']>>;

export const psqlIn = (
  started: StartedPostgreSqlContainer,
  database: string,
  ...args: readonly string[]
): Promise<ExecResult> => started.exec(['psql', '-U', started.getUsername(), '-d', database, '-At', ...args]);

export const psql = (started: StartedPostgreSqlContainer, ...args: readonly string[]): Promise<ExecResult> =>
  psqlIn(started, started.getDatabase(), ...args);

export const queryOf =
  (started: StartedPostgreSqlContainer, database: string = started.getDatabase()) =>
  async (sql: string): Promise<string> => {
    const result = await psqlIn(started, database, '-c', sql);
    if (result.exitCode !== 0) throw new Error(result.output);
    return result.output.trim();
  };

export const cutMigrations = (folder: string, tag: string, destination: string): string => {
  rmSync(destination, { recursive: true, force: true });
  cpSync(folder, destination, { recursive: true });
  const journalFile = path.join(destination, JOURNAL);
  writeFileSync(journalFile, journalUpTo(readFileSync(journalFile, 'utf8'), tag));
  return destination;
};

export const withExtras = (source: string, extra: readonly string[], scratch: string): string => {
  const folder = path.join(scratch, 'drizzle');
  cpSync(source, folder, { recursive: true });
  const journalFile = path.join(folder, JOURNAL);
  const journal = JSON.parse(readFileSync(journalFile, 'utf8')) as {
    entries: { idx: number; version: string; when: number; tag: string; breakpoints: boolean }[];
  };
  for (const file of extra) {
    const last = journal.entries.at(-1);
    const idx = (last?.idx ?? -1) + 1;
    const tag = `${String(idx).padStart(4, '0')}_${path.basename(file, '.sql')}`;
    journal.entries.push({ idx, version: last?.version ?? '7', when: (last?.when ?? 0) + 1, tag, breakpoints: true });
    writeFileSync(path.join(folder, `${tag}.sql`), readFileSync(path.resolve(file), 'utf8'));
    const declaration = path.resolve(path.dirname(file), `${path.basename(file, '.sql')}.json`);
    if (existsSync(declaration)) {
      mkdirSync(path.join(folder, 'declarations'), { recursive: true });
      writeFileSync(path.join(folder, 'declarations', `${tag}.json`), readFileSync(declaration, 'utf8'));
    }
  }
  writeFileSync(journalFile, JSON.stringify(journal, null, 2));
  return folder;
};

let container: StartedPostgreSqlContainer | undefined;

const drizzleKit = (databasePackage: string): string =>
  path.join(databasePackage, 'node_modules', 'drizzle-kit', 'bin.cjs');

const writeDrizzleConfig = (scratch: string, config: Record<string, unknown>): string => {
  const file = path.join(scratch, 'drizzle.config.mjs');
  writeFileSync(file, `export default ${JSON.stringify({ dialect: 'postgresql', ...config })};\n`);
  return file;
};

export function runMigrations(
  databaseUrl: string,
  databasePackage: string = DB_PACKAGE,
  config?: string,
): GateRun {
  return runGate(
    process.execPath,
    [drizzleKit(databasePackage), 'migrate', ...(config === undefined ? [] : ['--config', config])],
    databasePackage,
    { ...process.env, DATABASE_URL: databaseUrl },
  );
}

export const migrateFolder = (databaseUrl: string, folder: string, scratch: string): GateRun =>
  runMigrations(
    databaseUrl,
    DB_PACKAGE,
    writeDrizzleConfig(scratch, { out: folder, dbCredentials: { url: databaseUrl } }),
  );

export const pushSchema = (databaseUrl: string, schema: string, scratch: string): GateRun =>
  runGate(
    process.execPath,
    [
      drizzleKit(DB_PACKAGE),
      'push',
      '--config',
      writeDrizzleConfig(scratch, { schema, dbCredentials: { url: databaseUrl } }),
      '--force',
    ],
    DB_PACKAGE,
  );

function migrate(databaseUrl: string): void {
  const result = runMigrations(databaseUrl);

  if (result.status !== 0) {
    throw new Error(
      `Applying migrations to the test container failed.\n${result.stdout}\n${result.stderr}`,
    );
  }
}

export async function setup(): Promise<void> {
  container = await new PostgreSqlContainer(IMAGE).start();
  const databaseUrl = container.getConnectionUri();
  migrate(databaseUrl);
  process.env['TEST_DATABASE_URL'] = databaseUrl;
}

export async function teardown(): Promise<void> {
  await container?.stop();
  container = undefined;
  delete process.env['TEST_DATABASE_URL'];
}
