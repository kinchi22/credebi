import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { compareBalances, SKIPPED_NOTE } from './balances-comparison.ts';
import { checkEntryBalance } from './entry-balance.ts';
import { columnsOf, judgeBooks, readDeclarations, type BookRecord, type Declaration } from './books-comparison.ts';
import { takeRecord } from './books-records.ts';
import { REPO_ROOT, runCommand, type CommandRun } from './run-command.ts';
import { lines, MIGRATIONS_ROOT } from './find-pending-migrations.ts';
import {
  cutMigrations,
  DB_PACKAGE,
  queryOf,
  IMAGE,
  JOURNAL,
  migrateFolder,
  psql,
  runMigrations,
  withExtras,
} from './postgres-container.ts';
import {
  describeJudgement,
  describeParameters,
  journalOf,
  languagesOf,
  pendingAfter,
  plan,
  runMarker,
  scenariosOf,
  serverErrorLines,
  lastSnapshotName,
  summarize,
  UPGRADE_REFERENCE_DATE,
  UPGRADE_SEED,
  type BaseStep,
  type BooksStep,
  type StepOutcome,
} from './upgrade-report.ts';

const SCENARIO_SOURCE = 'packages/seeder/src/scenario.ts';
const LANGUAGE_SOURCE = 'packages/contracts/src/settings.ts';

const combined = (run: CommandRun): string => `${run.stdout}${run.stderr}`;

const git = (args: readonly string[]): CommandRun => runCommand('git', args, REPO_ROOT);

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
  const steps: readonly { readonly step: BaseStep; readonly start: () => CommandRun }[] = [
    {
      step: 'checkout',
      start: () => git(['worktree', 'add', '--detach', checkout, base]),
    },
    {
      step: 'install',
      start: () => runCommand('pnpm', ['install', '--frozen-lockfile', '--reporter=silent'], checkout, environment),
    },
    {
      step: 'migration',
      start: () => runMigrations(databaseUrl, path.join(checkout, 'packages', 'db')),
    },
    {
      step: 'seed',
      start: () =>
        runCommand(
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

const JOURNAL_FILE = `${MIGRATIONS_ROOT}${JOURNAL}`;

const snapshotFile = (name: string): string => `${MIGRATIONS_ROOT}meta/${name}`;

function baseSnapshot(base: string): string {
  const file = snapshotFile(lastSnapshotName(baseSource(base, JOURNAL_FILE)));
  const shown = git(['show', `${base}:${file}`]);
  if (shown.status !== 0) throw new Error(`${file} could not be read at ${base}.\n${combined(shown)}`);
  return shown.stdout;
}

const headSnapshot = (): string =>
  readFileSync(
    path.join(REPO_ROOT, snapshotFile(lastSnapshotName(readFileSync(path.join(REPO_ROOT, JOURNAL_FILE), 'utf8')))),
    'utf8',
  );

const declarationFiles = (folder: string): readonly { readonly file: string; readonly text: string }[] =>
  existsSync(folder)
    ? readdirSync(folder, { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => ({ file: entry.name, text: readFileSync(path.join(folder, entry.name), 'utf8') }))
    : [];

const declarationsOf = (pending: readonly string[], scratch: string) =>
  taking('declarations', () => {
    const folder = path.join(scratch, 'drizzle');
    const journal = readFileSync(path.join(folder, JOURNAL), 'utf8');
    const declared = readDeclarations(
      declarationFiles(path.join(folder, 'declarations')),
      journalOf(journal).map((entry) => entry.tag),
      pending,
    );
    if (declared.problems.length > 0) throw new Error(declared.problems.join('\n'));
    return declared.declarations;
  });

const hasSummarize = (base: string): boolean => {
  const parsed: unknown = JSON.parse(baseSource(base, 'package.json') || '{}');
  const scripts: unknown = typeof parsed === 'object' && parsed !== null ? Reflect.get(parsed, 'scripts') : undefined;
  return typeof scripts === 'object' && scripts !== null && Reflect.has(scripts, 'db:summarize');
};

const summarizeIn = (folder: string, databaseUrl: string): CommandRun =>
  runCommand('pnpm', ['--silent', 'db:summarize', '--date', UPGRADE_REFERENCE_DATE], folder, {
    ...process.env,
    DATABASE_URL: databaseUrl,
  });

type BaseSummary = { readonly summary: string | undefined };

const baseSummaryOf = (checkout: string, base: string, databaseUrl: string) =>
  taking<BaseSummary>('base summary', () => {
    if (!hasSummarize(base)) return { summary: undefined };
    const result = summarizeIn(checkout, databaseUrl);
    if (result.status !== 0) throw new Error(combined(result));
    return { summary: result.stdout };
  });

async function compareHalf(
  container: StartedPostgreSqlContainer,
  base: string,
  before: BookRecord,
  baseSummary: BaseSummary,
  pending: readonly string[],
  scratch: string,
): Promise<readonly StepOutcome[]> {
  const after = await taking('record after', () => takeRecord(queryOf(container)));
  if (after.value === undefined) return [after.outcome];
  const baseColumns = await taking('base snapshot', () => columnsOf(baseSnapshot(base)));
  if (baseColumns.value === undefined) return [after.outcome, baseColumns.outcome];
  const headColumns = await taking('head snapshot', () => columnsOf(headSnapshot()));
  if (headColumns.value === undefined) return [after.outcome, baseColumns.outcome, headColumns.outcome];
  const declared = await declarationsOf(pending, scratch);
  const settled = [after.outcome, baseColumns.outcome, headColumns.outcome, declared.outcome];
  if (declared.value === undefined) return settled;
  const judgement = judgeBooks(
    before,
    after.value,
    { base: baseColumns.value, head: headColumns.value },
    declared.value,
  );
  const compared = books('comparison', judgement.problems.length === 0 ? 0 : 1, describeJudgement(judgement));
  return compared.status === 0 ? [...settled, compared, ...balanceHalf(container, baseSummary, declared.value)] : [...settled, compared];
}

function balanceHalf(
  container: StartedPostgreSqlContainer,
  baseSummary: BaseSummary,
  declarations: readonly Declaration[],
): readonly StepOutcome[] {
  const summary = summarizeIn(REPO_ROOT, container.getConnectionUri());
  console.log(`summary: ${summary.status === 0 ? 'ok' : 'failed'}`);
  if (summary.status !== 0) return [books('summary', summary.status, combined(summary))];
  const problems = checkEntryBalance(summary.stdout);
  const settled = [books('summary', 0, ''), books('entry balance', problems.length === 0 ? 0 : 1, problems.join('\n'))];
  if (problems.length > 0) return settled;
  const compared = compareBalances(
    baseSummary.summary,
    summary.stdout,
    declarations.filter((declaration) => declaration.changesBalances).map((declaration) => declaration.tag),
  );
  const described = compared.skipped ? SKIPPED_NOTE : describeJudgement(compared.judgement);
  console.log(`balances: ${compared.skipped ? 'skipped' : compared.judgement.problems.length === 0 ? 'ok' : 'failed'}`);
  return [...settled, books('balances', compared.judgement.problems.length === 0 ? 0 : 1, described)];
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
): Promise<CommandRun> {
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

function compatibilityHalf(checkout: string, base: string, extra: readonly string[], scratch: string): StepOutcome {
  const head = withExtras(path.join(DB_PACKAGE, 'drizzle'), extra, path.join(scratch, 'compatibility'));
  const baseDrizzle = path.join(checkout, 'packages', 'db', 'drizzle');
  rmSync(baseDrizzle, { recursive: true, force: true });
  cpSync(head, baseDrizzle, { recursive: true });
  const result = runCommand(
    'pnpm',
    ['exec', 'vitest', 'run', '--config', 'vitest.integration.config.ts', '--project', 'integration', 'packages/core'],
    checkout,
    { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
  );
  console.log(`base integration tests on ${base}: ${result.status === 0 ? 'ok' : 'failed'}`);
  return { half: 'compatibility', status: result.status, output: combined(result) };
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
    const baseSummary =
      before?.value === undefined ? undefined : await baseSummaryOf(checkout, base, started.getConnectionUri());
    if (baseSummary !== undefined) outcomes.push(baseSummary.outcome);
    if (before?.value !== undefined && baseSummary?.value !== undefined) {
      const applied = await headHalf(started, extra, scratch);
      outcomes.push(applied);
      if (applied.status === 0) outcomes.push(...(await compareHalf(started, base, before.value, baseSummary.value, applied.half === 'head' ? applied.migrations : [], scratch)));
    }
    const checkedOut = ['checkout', 'install'].every((step) =>
      outcomes.some((outcome) => outcome.half === 'base' && outcome.step === step && outcome.status === 0),
    );
    if (checkedOut) outcomes.push(compatibilityHalf(checkout, base, extra, scratch));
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
