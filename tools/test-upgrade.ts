import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { MIGRATIONS_ROOT } from './find-pending-migrations.ts';
import {
  describeParameters,
  plan,
  summarize,
  UPGRADE_REFERENCE_DATE,
  UPGRADE_SEED,
  type BaseStep,
  type StepOutcome,
} from './upgrade-report.ts';

const IMAGE = 'postgres:18-alpine';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const JOURNAL = `${MIGRATIONS_ROOT}meta/_journal.json`;
const DRIZZLE_KIT = path.join('node_modules', 'drizzle-kit', 'bin.cjs');

type Run = { readonly status: number; readonly output: string };

type PendingMigration = { readonly name: string; readonly sql: string };

const run = (command: string, args: readonly string[], cwd: string, env: NodeJS.ProcessEnv = process.env): Run => {
  const result = spawnSync(command, [...args], {
    cwd,
    env,
    encoding: 'utf8',
    shell: false,
    maxBuffer: 64 * 1024 * 1024,
  });
  return {
    status: result.status ?? 1,
    output: `${result.stdout}${result.stderr}${result.error === undefined ? '' : String(result.error)}`,
  };
};

const git = (args: readonly string[]): Run => run('git', args, REPO_ROOT);

const lines = (text: string): readonly string[] => text.split('\n').filter((line) => line.trim() !== '');

function tagsOf(journal: string): readonly string[] {
  const parsed: unknown = JSON.parse(journal);
  const entries: unknown = typeof parsed === 'object' && parsed !== null ? Reflect.get(parsed, 'entries') : undefined;
  if (!Array.isArray(entries)) return [];
  return entries.flatMap((entry: unknown) => {
    const tag: unknown = typeof entry === 'object' && entry !== null ? Reflect.get(entry, 'tag') : undefined;
    return typeof tag === 'string' ? [tag] : [];
  });
}

function changedSince(base: string): readonly string[] {
  const tracked = git(['diff', '--name-only', base]);
  const untracked = git(['ls-files', '--others', '--exclude-standard']);
  return [...lines(tracked.output), ...lines(untracked.output)];
}

function pendingMigrations(base: string, extra: readonly string[]): readonly PendingMigration[] {
  const priorTags = new Set(tagsOf(git(['show', `${base}:${JOURNAL}`]).output));
  const pending = tagsOf(readFileSync(path.join(REPO_ROOT, JOURNAL), 'utf8')).filter((tag) => !priorTags.has(tag));
  return [
    ...pending.map((tag) => ({
      name: tag,
      sql: readFileSync(path.join(REPO_ROOT, MIGRATIONS_ROOT, `${tag}.sql`), 'utf8'),
    })),
    ...extra.map((file) => ({
      name: path.basename(file, '.sql'),
      sql: readFileSync(path.resolve(file), 'utf8'),
    })),
  ];
}

function baseHalf(directory: string, databaseUrl: string): readonly StepOutcome[] {
  const environment = { ...process.env, DATABASE_URL: databaseUrl };
  const steps: readonly { readonly step: BaseStep; readonly start: () => Run }[] = [
    {
      step: 'install',
      start: () => run('pnpm', ['install', '--frozen-lockfile', '--reporter=silent'], directory, environment),
    },
    {
      step: 'migration',
      start: () => run(process.execPath, [DRIZZLE_KIT, 'migrate'], path.join(directory, 'packages', 'db'), environment),
    },
    {
      step: 'seed',
      start: () =>
        run(
          'pnpm',
          ['db:seed', 'all', '--seed', String(UPGRADE_SEED), '--date', UPGRADE_REFERENCE_DATE],
          directory,
          environment,
        ),
    },
  ];
  const outcomes: StepOutcome[] = [];
  for (const { step, start } of steps) {
    const result = start();
    console.log(`base ${step}: ${result.status === 0 ? 'ok' : 'failed'}`);
    if (step === 'seed') console.log(result.output);
    outcomes.push({ half: 'base', step, ...result });
    if (result.status !== 0) break;
  }
  return outcomes;
}

async function headHalf(
  container: StartedPostgreSqlContainer,
  migrations: readonly PendingMigration[],
): Promise<readonly StepOutcome[]> {
  const outcomes: StepOutcome[] = [];
  for (const migration of migrations) {
    const result = await container.exec([
      'psql',
      '-U',
      container.getUsername(),
      '-d',
      container.getDatabase(),
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      migration.sql,
    ]);
    console.log(`head ${migration.name}: ${result.exitCode === 0 ? 'ok' : 'failed'}`);
    outcomes.push({ half: 'head', migration: migration.name, status: result.exitCode, output: result.output });
    if (result.exitCode !== 0) break;
  }
  return outcomes;
}

async function upgrade(requestedBase: string, extra: readonly string[]): Promise<number> {
  const resolved = git(['rev-parse', '--verify', `${requestedBase}^{commit}`]);
  if (resolved.status !== 0) {
    console.error(`The base commit ${requestedBase} does not exist here.\n${resolved.output}`);
    return 2;
  }
  const base = resolved.output.trim();
  const changed = changedSince(base).concat(extra.map((file) => `${MIGRATIONS_ROOT}${path.basename(file)}`));
  const decision = plan(changed);
  console.log(
    describeParameters({
      base,
      head: git(['rev-parse', 'HEAD']).output.trim(),
      seed: UPGRADE_SEED,
      referenceDate: UPGRADE_REFERENCE_DATE,
    }),
  );
  console.log(decision.reason);
  if (!decision.run) return 0;

  const directory = mkdtempSync(path.join(tmpdir(), 'credebi-upgrade-'));
  const checkout = path.join(directory, 'base');
  let container: StartedPostgreSqlContainer | undefined;
  try {
    const added = git(['worktree', 'add', '--detach', checkout, base]);
    if (added.status !== 0) {
      const report = summarize([{ half: 'base', step: 'install', status: added.status, output: added.output }]);
      console.error(report.text);
      return 1;
    }
    container = await new PostgreSqlContainer(IMAGE).start();
    const outcomes = [...baseHalf(checkout, container.getConnectionUri())];
    if (outcomes.every((outcome) => outcome.status === 0) && outcomes.length === 3) {
      outcomes.push(...(await headHalf(container, pendingMigrations(base, extra))));
    }
    const report = summarize(outcomes);
    (report.passed ? console.log : console.error)(report.text);
    return report.passed ? 0 : 1;
  } finally {
    await container?.stop();
    git(['worktree', 'remove', '--force', checkout]);
    rmSync(directory, { recursive: true, force: true });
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
