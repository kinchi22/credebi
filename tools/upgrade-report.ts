import type { Judgement } from './books-comparison.ts';
import { MIGRATIONS_ROOT, migrationsAmong } from './find-pending-migrations.ts';

export const UPGRADE_SEED = 1;

export const UPGRADE_REFERENCE_DATE = '2026-01-15';

export type Plan = {
  readonly run: boolean;
  readonly reason: string;
};

export function plan(changed: readonly string[]): Plan {
  const migrations = migrationsAmong(changed);
  if (migrations.length === 0) {
    return {
      run: false,
      reason: `Nothing under ${MIGRATIONS_ROOT} differs between base and head, so there is nothing to upgrade.`,
    };
  }
  return {
    run: true,
    reason: [
      `${String(migrations.length)} file(s) under ${MIGRATIONS_ROOT} differ between base and head:`,
      ...migrations.map((file) => `  ${file}`),
    ].join('\n'),
  };
}

export type BaseStep = 'checkout' | 'install' | 'migration' | 'seed';

export type BooksStep =
  | 'record before'
  | 'record after'
  | 'base snapshot'
  | 'head snapshot'
  | 'declarations'
  | 'comparison'
  | 'base summary'
  | 'summary'
  | 'entry balance'
  | 'balances';

export type StepOutcome =
  | {
      readonly half: 'books';
      readonly step: BooksStep;
      readonly status: number;
      readonly output: string;
    }
  | {
      readonly half: 'base';
      readonly step: BaseStep;
      readonly status: number;
      readonly output: string;
    }
  | {
      readonly half: 'compatibility';
      readonly status: number;
      readonly output: string;
    }
  | {
      readonly half: 'head';
      readonly migrations: readonly string[];
      readonly status: number;
      readonly output: string;
    };

export type Scenario = {
  readonly name: string;
  readonly version: number;
  readonly routine: boolean;
};

export type Parameters = {
  readonly base: string;
  readonly head: string;
  readonly seed: number;
  readonly referenceDate: string;
  readonly scenarios: readonly Scenario[];
  readonly languages: readonly string[];
};

export type Report = {
  readonly passed: boolean;
  readonly text: string;
};

export type JournalEntry = {
  readonly tag: string;
  readonly when: number;
};

const SCENARIO_ENTRY = /(\w+):\s*\{\s*version:\s*(\d+),\s*routine:\s*(true|false)/g;

const LANGUAGE_LIST = /languageSchema\s*=\s*z\.enum\(\[([^\]]*)\]\)/;

export function scenariosOf(source: string): readonly Scenario[] {
  return [...source.matchAll(SCENARIO_ENTRY)].map(([, name = '', version = '0', routine = 'false']) => ({
    name,
    version: Number(version),
    routine: routine === 'true',
  }));
}

export function languagesOf(source: string): readonly string[] {
  const list = LANGUAGE_LIST.exec(source)?.[1] ?? '';
  return [...list.matchAll(/'([^']+)'/g)].map(([, language = '']) => language);
}

export function journalOf(journal: string): readonly JournalEntry[] {
  const parsed: unknown = JSON.parse(journal);
  const entries: unknown = typeof parsed === 'object' && parsed !== null ? Reflect.get(parsed, 'entries') : undefined;
  if (!Array.isArray(entries)) return [];
  return entries.flatMap((entry: unknown) => {
    const tag: unknown = typeof entry === 'object' && entry !== null ? Reflect.get(entry, 'tag') : undefined;
    const when: unknown = typeof entry === 'object' && entry !== null ? Reflect.get(entry, 'when') : undefined;
    return typeof tag === 'string' && typeof when === 'number' ? [{ tag, when }] : [];
  });
}

export const pendingAfter = (entries: readonly JournalEntry[], lastApplied: number): readonly string[] =>
  entries.filter((entry) => entry.when > lastApplied).map((entry) => entry.tag);

export function journalUpTo(journal: string, tag: string): string {
  const parsed: unknown = JSON.parse(journal);
  const entries: unknown = typeof parsed === 'object' && parsed !== null ? Reflect.get(parsed, 'entries') : undefined;
  const all = Array.isArray(entries) ? (entries as readonly unknown[]) : [];
  const cut = all.findIndex((entry) => typeof entry === 'object' && entry !== null && Reflect.get(entry, 'tag') === tag);
  return JSON.stringify({ ...(parsed as object), entries: cut < 0 ? all : all.slice(0, cut + 1) }, null, 2);
}

export const runMarker = (attempt: number): string => `upgrade-head-run-${String(attempt)}`;

const escapeForPattern = (text: string): string => text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

const markerPattern = (marker: string): RegExp => new RegExp(`(?<![\\w-])${escapeForPattern(marker)}(?![\\w-])`);

export function linesAfterLast(text: string, marker: string): string {
  const pattern = markerPattern(marker);
  const all = text.split('\n');
  const at = all.findLastIndex((line) => pattern.test(line));
  return at < 0 ? '' : all.slice(at + 1).join('\n');
}

export type MarkerWrite = {
  readonly status: number;
  readonly output: string;
};

const SERVER_ERROR = /\b(ERROR|DETAIL|STATEMENT):/;

export function serverErrorLines(logs: string, marker: string, write: MarkerWrite): string {
  if (write.status !== 0) {
    return `The run marker could not be written, so no server log lines are shown.\n${write.output.trim()}`;
  }
  if (!markerPattern(marker).test(logs)) {
    return 'The run marker was not found in the server log, so no server log lines are shown.';
  }
  return linesAfterLast(logs, marker)
    .split('\n')
    .filter((line) => SERVER_ERROR.test(line))
    .join('\n');
}

const TAIL_CHARACTERS = 4000;

const tail = (output: string): string => output.trim().slice(-TAIL_CHARACTERS);

const UNREAD = 'could not be read from the base commit';

export function describeParameters(parameters: Parameters): string {
  const routine = parameters.scenarios.filter((scenario) => scenario.routine);
  return [
    `Base commit: ${parameters.base}`,
    `Head commit: ${parameters.head}`,
    `Seed: ${String(parameters.seed)}`,
    `Reference date: ${parameters.referenceDate}`,
    `Scenarios: ${routine.length === 0 ? UNREAD : routine.map((scenario) => `${scenario.name} (version ${String(scenario.version)})`).join(', ')}`,
    `Languages: ${parameters.languages.length === 0 ? UNREAD : parameters.languages.join(', ')}`,
  ].join('\n');
}

const PROBLEMS_SHOWN = 20;

export function describeProblems(problems: readonly string[]): string {
  const shown = problems.slice(0, PROBLEMS_SHOWN);
  const hidden = problems.length - shown.length;
  return [...shown, ...(hidden > 0 ? [`... and ${String(hidden)} more`] : [])].join('\n');
}

export function describeJudgement(judgement: Pick<Judgement, 'problems' | 'covered' | 'unused'>): string {
  return [
    ...(judgement.problems.length === 0 ? [] : [describeProblems(judgement.problems)]),
    ...(judgement.covered.length === 0
      ? []
      : ['Differences covered by a Data change declaration:', describeProblems(judgement.covered)]),
    ...(judgement.unused.length === 0
      ? []
      : ['Declared but did not happen:', ...judgement.unused.map((line) => `  ${line}`)]),
  ].join('\n');
}

export function lastSnapshotName(journal: string): string {
  const last = journalOf(journal).at(-1);
  if (last === undefined) throw new Error('The journal names no migration, so it names no snapshot.');
  return `${last.tag.slice(0, 4)}_snapshot.json`;
}

const FULL_OUTPUT: ReadonlySet<BooksStep> = new Set(['comparison', 'declarations', 'entry balance', 'balances']);

const BOOKS_HEADINGS: Partial<Record<BooksStep, string>> = {
  'entry balance': 'The books hold an Unbalanced Entry, or could not be checked for one, at the entry balance step.',
  balances: 'The Account balances or Net worth changed, or could not be compared, at the balances step.',
};

const FAILED_HEADINGS = ['Failed Suites', 'Failed Tests'];

const failedTests = (output: string): string => {
  const found = FAILED_HEADINGS.map((heading) => output.indexOf(heading)).filter((at) => at >= 0);
  return (found.length === 0 ? tail(output) : output.slice(Math.min(...found))).trim();
};

const describeFailure = (outcome: StepOutcome): string => {
  if (outcome.half === 'compatibility') {
    return `The base commit's repository integration tests failed on the head's schema, at the base integration tests step.\n${failedTests(outcome.output)}`;
  }
  if (outcome.half === 'books') {
    const body = FULL_OUTPUT.has(outcome.step) ? outcome.output : tail(outcome.output);
    const heading = BOOKS_HEADINGS[outcome.step] ?? `The books changed or could not be compared, at the ${outcome.step} step.`;
    return `${heading}\n${body}`;
  }
  if (outcome.half === 'base') {
    return `The base half failed at its ${outcome.step}, so the head's migrations were not tried.\n${tail(outcome.output)}`;
  }
  const [only] = outcome.migrations;
  const named =
    only === undefined
      ? 'The head migrations could not be applied.'
      : `The head migration ${only} failed.`;
  return `${named}\n${tail(outcome.output)}`;
};

const NOTED: ReadonlySet<BooksStep> = new Set(['comparison', 'balances']);

const COMPATIBLE = "The base commit's repository integration tests passed on the head's schema.";

export function summarize(outcomes: readonly StepOutcome[]): Report {
  const compatibility = outcomes.find((outcome) => outcome.half === 'compatibility');
  const settled = outcomes.filter((outcome) => outcome.half !== 'compatibility');
  const failures = [
    ...settled.filter((outcome) => outcome.status !== 0).slice(0, 1),
    ...(compatibility !== undefined && compatibility.status !== 0 ? [compatibility] : []),
  ];
  if (failures.length > 0) {
    return { passed: false, text: `Migration upgrade FAILED. ${failures.map(describeFailure).join('\n\n')}` };
  }
  const migrations = settled.flatMap((outcome) => (outcome.half === 'head' ? outcome.migrations : []));
  const headline =
    migrations.length === 0
      ? 'Migration upgrade passed: the base half succeeded and the head had no pending migration to apply.'
      : `Migration upgrade passed: applied ${migrations.join(', ')} to the seeded books.`;
  const notes = settled.flatMap((outcome) =>
    outcome.half === 'books' && NOTED.has(outcome.step) && outcome.output !== '' ? [outcome.output] : [],
  );
  return { passed: true, text: [headline, ...notes, ...(compatibility === undefined ? [] : [COMPATIBLE])].join('\n') };
}
