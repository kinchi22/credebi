import path from 'node:path';
import { runGate, type GateRun } from '../gates/run-gate.ts';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';

export const IMAGE = 'postgres:18-alpine';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const DB_PACKAGE = path.join(REPO_ROOT, 'packages', 'db');

let container: StartedPostgreSqlContainer | undefined;

export function runMigrations(
  databaseUrl: string,
  databasePackage: string = DB_PACKAGE,
  config?: string,
): GateRun {
  return runGate(
    process.execPath,
    [
      path.join(databasePackage, 'node_modules', 'drizzle-kit', 'bin.cjs'),
      'migrate',
      ...(config === undefined ? [] : ['--config', config]),
    ],
    databasePackage,
    { ...process.env, DATABASE_URL: databaseUrl },
  );
}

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
