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
  journalUpTo,
  languagesOf,
  linesAfterLast,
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
const RUN_MARKER = 'upgrade-head-run';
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

const withExtras = (source: string, extra: readonly string[], scratch: string): string => {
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
  }
  writeFileSync(journalFile, JSON.stringify(journal, null, 2));
  return folder;
};

const migrateFolder = (databaseUrl: string, folder: string, scratch: string): GateRun => {
  const config = path.join(scratch, 'drizzle.config.mjs');
  writeFileSync(
    config,
    `export default ${JSON.stringify({ dialect: 'postgresql', out: folder, dbCredentials: { url: databaseUrl } })};\n`,
  );
  return runMigrations(databaseUrl, DB_PACKAGE, config);
};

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

type ExecResult = Awaited<ReturnType<StartedPostgreSqlContainer['exec']>>;

const psql = (container: StartedPostgreSqlContainer, ...args: readonly string[]): Promise<ExecResult> =>
  container.exec(['psql', '-U', container.getUsername(), '-d', container.getDatabase(), '-At', ...args]);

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

const SERVER_ERROR = /\b(ERROR|DETAIL|STATEMENT):/;

async function attempt(
  container: StartedPostgreSqlContainer,
  folder: string,
  scratch: string,
): Promise<GateRun> {
  await psql(container, '-c', `do $$ begin raise warning '${RUN_MARKER}'; end $$`);
  const result = migrateFolder(container.getConnectionUri(), folder, scratch);
  if (result.status === 0) return result;
  const logged = linesAfterLast(await readLogs(container), RUN_MARKER);
  const errors = lines(logged).filter((line) => SERVER_ERROR.test(line));
  return { ...result, stderr: `${result.stderr}\n${errors.join('\n')}` };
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
    const cut = path.join(scratch, 'cut');
    rmSync(cut, { recursive: true, force: true });
    cpSync(folder, cut, { recursive: true });
    writeFileSync(path.join(cut, JOURNAL), journalUpTo(journal, tag));
    const result = await attempt(container, cut, scratch);
    if (result.status !== 0) {
      return { half: 'head', migrations: [tag], status: result.status, output: combined(result) };
    }
  }
  return { half: 'head', migrations: pending, status: full.status, output: combined(full) };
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
      outcomes.push(await headHalf(container, extra, scratch));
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
