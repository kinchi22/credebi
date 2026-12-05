import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { runGate, type GateRun } from './gates/run-gate.ts';
import { lines, MIGRATIONS_ROOT } from './find-pending-migrations.ts';
import { IMAGE, runMigrations } from './integration/postgres-container.ts';
import {
  describeParameters,
  journalOf,
  languagesOf,
  pendingAfter,
  plan,
  scenariosOf,
  summarize,
  UPGRADE_REFERENCE_DATE,
  UPGRADE_SEED,
  type BaseStep,
  type StepOutcome,
} from './upgrade-report.ts';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const DB_PACKAGE = path.join(REPO_ROOT, 'packages', 'db');
const JOURNAL = 'meta/_journal.json';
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

type Head = { readonly folder: string; readonly config: string | undefined };

function headWith(extra: readonly string[], scratch: string): Head {
  const source = path.join(DB_PACKAGE, 'drizzle');
  if (extra.length === 0) return { folder: source, config: undefined };

  const folder = path.join(scratch, 'drizzle');
  cpSync(source, folder, { recursive: true });
  const journalFile = path.join(folder, JOURNAL);
  const journal = JSON.parse(readFileSync(journalFile, 'utf8')) as {
    entries: { idx: number; version: string; when: number; tag: string; breakpoints: boolean }[];
  };
  for (const file of extra) {
    const last = journal.entries.at(-1);
    const tag = `${String((last?.idx ?? -1) + 1).padStart(4, '0')}_${path.basename(file, '.sql')}`;
    journal.entries.push({
      idx: (last?.idx ?? -1) + 1,
      version: last?.version ?? '7',
      when: (last?.when ?? 0) + 1,
      tag,
      breakpoints: true,
    });
    writeFileSync(path.join(folder, `${tag}.sql`), readFileSync(path.resolve(file), 'utf8'));
  }
  writeFileSync(journalFile, JSON.stringify(journal, null, 2));
  return { folder, config: path.join(scratch, 'drizzle.config.mjs') };
}

function writeConfig(head: Head, databaseUrl: string): void {
  if (head.config === undefined) return;
  writeFileSync(
    head.config,
    `export default ${JSON.stringify({ dialect: 'postgresql', out: head.folder, dbCredentials: { url: databaseUrl } })};\n`,
  );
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
    outcomes.push({ half: 'base', step, status: result.status, output: combined(result) });
    if (result.status !== 0) break;
  }
  return outcomes;
}

async function lastApplied(container: StartedPostgreSqlContainer): Promise<number> {
  const result = await container.exec([
    'psql',
    '-U',
    container.getUsername(),
    '-d',
    container.getDatabase(),
    '-At',
    '-c',
    'select coalesce(max(created_at), 0) from drizzle.__drizzle_migrations',
  ]);
  return Number(result.output.trim());
}

const SERVER_ERROR = /\b(ERROR|DETAIL|STATEMENT):/;

function serverErrors(container: StartedPostgreSqlContainer): string {
  const logs = runGate('docker', ['logs', container.getId()], REPO_ROOT);
  return lines(`${logs.stdout}${logs.stderr}`)
    .filter((line) => SERVER_ERROR.test(line))
    .join('\n');
}

async function headHalf(container: StartedPostgreSqlContainer, head: Head): Promise<StepOutcome> {
  const pending = pendingAfter(
    journalOf(readFileSync(path.join(head.folder, JOURNAL), 'utf8')),
    await lastApplied(container),
  );
  writeConfig(head, container.getConnectionUri());
  const result = runMigrations(container.getConnectionUri(), DB_PACKAGE, head.config);
  console.log(`head ${pending.join(', ')}: ${result.status === 0 ? 'ok' : 'failed'}`);
  const errors = result.status === 0 ? '' : serverErrors(container);
  return { half: 'head', migrations: pending, status: result.status, output: `${combined(result)}\n${errors}` };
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
    container = await new PostgreSqlContainer(IMAGE).start();
    const outcomes = [...baseHalf(checkout, base, container.getConnectionUri())];
    if (outcomes.every((outcome) => outcome.status === 0)) {
      outcomes.push(await headHalf(container, headWith(extra, scratch)));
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
