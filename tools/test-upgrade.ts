import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { columnsOf, compareBooks, type BookRecord } from './books-comparison.ts';
import { takeRecord } from './books-records.ts';
import { runGate, type GateRun } from './gates/run-gate.ts';
import { lines, MIGRATIONS_ROOT } from './find-pending-migrations.ts';
import {
  cutMigrations,
  IMAGE,
  JOURNAL,
  migrateFolder,
  psql,
  runMigrations,
  withExtras,
} from './integration/postgres-container.ts';
import {
  describeParameters,
  describeProblems,
  journalOf,
  languagesOf,
  pendingAfter,
  plan,
  runMarker,
  scenariosOf,
  serverErrorLines,
  snapshotNames,
  summarize,
  UPGRADE_REFERENCE_DATE,
  UPGRADE_SEED,
  type BaseStep,
  type BooksStep,
  type StepOutcome,
} from './upgrade-report.ts';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const DB_PACKAGE = path.join(REPO_ROOT, 'packages', 'db');
const SCENARIO_SOURCE = 'packages/seeder/src/scenario.ts';
const LANGUAGE_SOURCE = 'packages/contracts/src/settings.ts';

const combined = (run: GateRun): string => `${run.stdout}${run.stderr}`;

const git = (args: readonly string[]): GateRun => runGate('git', args, REPO_ROOT);

const baseSource = (base: string, file: string): string => {
  const shown = git(['show', `${base}:${file}`]);
  return shown.status === 0 ? shown.stdout : '';
};

function changedSince(base: string): readonly string[] {
  return [
    ...lines(git(['diff', '--name-only', base]).stdout),
    ...lines(git(['ls-files', '--others', '--exclude-standard']).stdout),
  ];
}

function baseHalf(checkout: string, base: string, databaseUrl: string): readonly StepOutcome[] {
  const environment = { ...process.env, DATABASE_URL: databaseUrl };
  const steps: readonly { readonly step: BaseStep; readonly start: () => GateRun }[] = [
    {
      step: 'checkout',
      start: () => git(['worktree', 'add', '--detach', checkout, base]),
    },
    {
      step: 'install',
      start: () => runGate('pnpm', ['install', '--frozen-lockfile', '--reporter=silent'], checkout, environment),
    },
    {
      step: 'migration',
      start: () => runMigrations(databaseUrl, path.join(checkout, 'packages', 'db')),
    },
    {
      step: 'seed',
      start: () =>
        runGate(
          'pnpm',
          ['db:seed', 'all', '--seed', String(UPGRADE_SEED), '--date', UPGRADE_REFERENCE_DATE],
          checkout,
          environment,
        ),
    },
  ];
  const outcomes: StepOutcome[] = [];
  for (const { step, start } of steps) {
    const result = start();
    console.log(`base ${step}: ${result.status === 0 ? 'ok' : 'failed'}`);
    if (step === 'seed' && result.status === 0) console.log(result.stdout);
    outcomes.push({ half: 'base', step, status: result.status, output: combined(result) });
    if (result.status !== 0) break;
  }
  return outcomes;
}

type Taken<T> = { readonly outcome: StepOutcome; readonly value?: T };

const books = (step: BooksStep, status: number, output: string): StepOutcome => ({
  half: 'books',
  step,
  status,
  output,
});

async function taking<T>(step: BooksStep, work: () => Promise<T> | T): Promise<Taken<T>> {
  try {
    const value = await work();
    console.log(`${step}: ok`);
    return { outcome: books(step, 0, ''), value };
  } catch (error) {
    return { outcome: books(step, 1, error instanceof Error ? error.message : String(error)) };
  }
}

const queryOf =
  (container: StartedPostgreSqlContainer) =>
  async (sql: string): Promise<string> => {
    const result = await psql(container, '-c', sql);
    if (result.exitCode !== 0) throw new Error(result.output);
    return result.output.trim();
  };

const JOURNAL_FILE = `${MIGRATIONS_ROOT}${JOURNAL}`;

function latestSnapshot(journal: string, read: (name: string) => string | undefined): string {
  for (const name of snapshotNames(journal)) {
    const found = read(name);
    if (found !== undefined) return found;
  }
  throw new Error(`No snapshot named by the journal could be read.`);
}

function baseSnapshot(base: string): string {
  const journal = baseSource(base, JOURNAL_FILE);
  return latestSnapshot(journal, (name) => {
    const shown = git(['show', `${base}:${MIGRATIONS_ROOT}${JOURNAL.replace('_journal.json', name)}`]);
    return shown.status === 0 ? shown.stdout : undefined;
  });
}

function headSnapshot(): string {
  const folder = path.join(DB_PACKAGE, 'drizzle');
  const journal = readFileSync(path.join(folder, JOURNAL), 'utf8');
  return latestSnapshot(journal, (name) => {
    try {
      return readFileSync(path.join(folder, 'meta', name), 'utf8');
    } catch {
      return undefined;
    }
  });
}

async function compareHalf(
  container: StartedPostgreSqlContainer,
  base: string,
  before: BookRecord,
): Promise<readonly StepOutcome[]> {
  const after = await taking('record after', () => takeRecord(queryOf(container)));
  if (after.value === undefined) return [after.outcome];
  const baseColumns = await taking('base snapshot', () => columnsOf(baseSnapshot(base)));
  if (baseColumns.value === undefined) return [after.outcome, baseColumns.outcome];
  const headColumns = await taking('head snapshot', () => columnsOf(headSnapshot()));
  if (headColumns.value === undefined) return [after.outcome, baseColumns.outcome, headColumns.outcome];
  const problems = compareBooks(before, after.value, { base: baseColumns.value, head: headColumns.value });
  return [
    after.outcome,
    baseColumns.outcome,
    headColumns.outcome,
    books('comparison', problems.length === 0 ? 0 : 1, describeProblems(problems)),
  ];
}

const LOG_IDLE_MILLISECONDS = 1500;

function readLogs(container: StartedPostgreSqlContainer): Promise<string> {
  return new Promise((resolve, reject) => {
    void container.logs().then((stream) => {
      const chunks: string[] = [];
      let idle = setTimeout(done, LOG_IDLE_MILLISECONDS);
      function done(): void {
        stream.destroy();
        resolve(chunks.join(''));
      }
      stream.on('data', (chunk: Buffer | string) => {
        chunks.push(String(chunk));
        clearTimeout(idle);
        idle = setTimeout(done, LOG_IDLE_MILLISECONDS);
      });
      stream.on('error', reject);
    }, reject);
  });
}

let attempts = 0;

async function attempt(
  container: StartedPostgreSqlContainer,
  folder: string,
  scratch: string,
): Promise<GateRun> {
  attempts += 1;
  const marker = runMarker(attempts);
  const written = await psql(container, '-c', `do $$ begin raise warning '${marker}'; end $$`);
  const result = migrateFolder(container.getConnectionUri(), folder, scratch);
  if (result.status === 0) return result;
  const logged = serverErrorLines(await readLogs(container), marker, {
    status: written.exitCode,
    output: written.output,
  });
  return { ...result, stderr: `${result.stderr}\n${logged}` };
}

async function headHalf(
  container: StartedPostgreSqlContainer,
  extra: readonly string[],
  scratch: string,
): Promise<StepOutcome> {
  const applied = await psql(
    container,
    '-c',
    'select coalesce(max(created_at), 0) from drizzle.__drizzle_migrations',
  );
  const lastApplied = Number(applied.output.trim());
  if (applied.exitCode !== 0 || !Number.isFinite(lastApplied)) {
    return {
      half: 'head',
      migrations: [],
      status: 1,
      output: `The last applied migration could not be read.\n${applied.output}`,
    };
  }

  const folder = withExtras(path.join(DB_PACKAGE, 'drizzle'), extra, scratch);
  const journal = readFileSync(path.join(folder, JOURNAL), 'utf8');
  const pending = pendingAfter(journalOf(journal), lastApplied);
  const full = await attempt(container, folder, scratch);
  console.log(`head ${pending.join(', ')}: ${full.status === 0 ? 'ok' : 'failed'}`);
  if (full.status === 0) {
    return { half: 'head', migrations: pending, status: 0, output: combined(full) };
  }

  for (const tag of pending) {
    const cut = cutMigrations(folder, tag, path.join(scratch, 'cut'));
    const result = await attempt(container, cut, scratch);
    if (result.status !== 0) {
      return { half: 'head', migrations: [tag], status: result.status, output: combined(result) };
    }
  }
  return { half: 'head', migrations: [], status: full.status, output: combined(full) };
}

async function upgrade(requestedBase: string, extra: readonly string[]): Promise<number> {
  const resolved = git(['rev-parse', '--verify', `${requestedBase}^{commit}`]);
  if (resolved.status !== 0) {
    console.error(`The base commit ${requestedBase} does not exist here.\n${combined(resolved)}`);
    return 2;
  }
  const base = resolved.stdout.trim();
  console.log(
    describeParameters({
      base,
      head: git(['rev-parse', 'HEAD']).stdout.trim(),
      seed: UPGRADE_SEED,
      referenceDate: UPGRADE_REFERENCE_DATE,
      scenarios: scenariosOf(baseSource(base, SCENARIO_SOURCE)),
      languages: languagesOf(baseSource(base, LANGUAGE_SOURCE)),
    }),
  );

  const decision = plan(
    changedSince(base).concat(extra.map((file) => `${MIGRATIONS_ROOT}${path.basename(file)}`)),
  );
  console.log(decision.reason);
  if (!decision.run) return 0;

  const scratch = mkdtempSync(path.join(tmpdir(), 'credebi-upgrade-'));
  const checkout = path.join(scratch, 'base');
  let container: StartedPostgreSqlContainer | undefined;
  try {
    const started = await new PostgreSqlContainer(IMAGE).start();
    container = started;
    const outcomes = [...baseHalf(checkout, base, started.getConnectionUri())];
    const before = outcomes.every((outcome) => outcome.status === 0)
      ? await taking('record before', () => takeRecord(queryOf(started)))
      : undefined;
    if (before !== undefined) outcomes.push(before.outcome);
    if (before?.value !== undefined) {
      const applied = await headHalf(started, extra, scratch);
      outcomes.push(applied);
      if (applied.status === 0) outcomes.push(...(await compareHalf(started, base, before.value)));
    }
    const report = summarize(outcomes);
    (report.passed ? console.log : console.error)(report.text);
    return report.passed ? 0 : 1;
  } finally {
    await container?.stop();
    git(['worktree', 'remove', '--force', checkout]);
    git(['worktree', 'prune']);
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      base: { type: 'string' },
      'extra-migration': { type: 'string', multiple: true, default: [] },
    },
  });
  if (values.base === undefined || values.base === '') {
    console.error('Usage: pnpm test:upgrade --base <commit>');
    process.exitCode = 2;
  } else {
    process.exitCode = await upgrade(values.base, values['extra-migration']);
  }
}
