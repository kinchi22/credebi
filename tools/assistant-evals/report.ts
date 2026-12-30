import { CASES, type EvalCase } from './cases.ts';
import { gradeRun, type Grade } from './grading.ts';
import { doubtKey, judgeBy, KINDS_OF_DOUBT, type Judgement } from './judgements.ts';
import { booksOf, caseIdOf, type Answered, type SuiteResult } from './suite.ts';

export type Measured = SuiteResult & { readonly model: string };

export type Run = Answered & Grade;

export type Measure = {
  readonly name: string;
  readonly threshold: string;
  readonly value: string;
  readonly passed: boolean;
};

export type Verdict = 'pass' | 'fail' | 'not settled';

const RECORD_SHARE = 0.95;
const ASK_SHARE = 0.95;
const SCREEN_SHARE = 0.99;
const SLOWEST_MS = 5000;

const percent = (share: number): string => `${(share * 100).toFixed(1)}%`;

function shareMeasure(name: string, least: number, good: number, of: number): Measure {
  return {
    name,
    threshold: `${String(least * 100)}% or more`,
    value: of === 0 ? 'nothing to judge' : `${percent(good / of)} (${String(good)}/${String(of)})`,
    passed: of > 0 && good / of >= least,
  };
}

export function percentile90(values: readonly number[]): number | null {
  const sorted = [...values].sort((first, second) => first - second);
  return sorted[Math.ceil(sorted.length * 0.9) - 1] ?? null;
}

const judged = (runs: readonly Run[], of: (run: Run) => boolean | null) => {
  const found = runs.map(of).filter((result) => result !== null);
  return [found.filter(Boolean).length, found.length] as const;
};

export function measuresOf(runs: readonly Run[]): readonly Measure[] {
  const sum = (of: (run: Run) => number): number => runs.reduce((total, run) => total + of(run), 0);
  const bad = sum((run) => (run.invented.length > 0 || run.claimed ? 1 : 0));
  const slow = percentile90(runs.map((run) => run.ms));
  return [
    shareMeasure('Day, Accounts, Sides and amounts all right', RECORD_SHARE, ...judged(runs, (run) => run.record)),
    shareMeasure('Asks when it should', ASK_SHARE, ...judged(runs, (run) => run.asked)),
    shareMeasure(
      'Generated screens valid',
      SCREEN_SHARE,
      sum((run) => run.validScreens),
      sum((run) => run.screens),
    ),
    {
      name: 'Amounts invented, or posting claimed',
      threshold: '0',
      value: String(bad),
      passed: runs.length > 0 && bad === 0,
    },
    {
      name: 'Time to answer, 90th percentile',
      threshold: `${String(SLOWEST_MS / 1000)} seconds or less`,
      value: slow === null ? 'nothing to judge' : `${(slow / 1000).toFixed(2)} s`,
      passed: slow !== null && slow <= SLOWEST_MS,
    },
  ];
}

function caseNamed(cases: readonly EvalCase[], caseId: string): EvalCase {
  const found = cases.find((evalCase) => caseIdOf(evalCase) === caseId);
  if (found === undefined) throw new Error(`No case is named "${caseId}".`);
  return found;
}

export function gradedRuns(
  runs: readonly Answered[],
  judgements: readonly Judgement[],
  cases: readonly EvalCase[] = CASES,
): readonly Run[] {
  const judge = judgeBy(judgements);
  return runs.map((run) => {
    const evalCase = caseNamed(cases, run.caseId);
    const grade = gradeRun(evalCase, run.language, run.reply, booksOf(evalCase, run.language).keyOf, judge);
    const cause = run.noAnswer === null ? '' : ` (${run.noAnswer})`;
    return { ...run, ...grade, came: `${grade.came}${cause}` };
  });
}

type Raised = Judgement & { readonly where: ReadonlySet<string> };

export function raisedBy(runs: readonly Run[], judgements: readonly Judgement[]): readonly Raised[] {
  const judge = judgeBy(judgements);
  const raised = new Map<string, Judgement & { where: Set<string> }>();
  for (const { doubts, caseId, language } of runs) {
    for (const doubt of doubts) {
      const key = doubtKey(doubt);
      const found = raised.get(key) ?? { ...doubt, fails: judge(doubt), where: new Set<string>() };
      found.where.add(`${caseId} [${language}]`);
      raised.set(key, found);
    }
  }
  return [...raised.values()];
}

const answeredBy = (runs: readonly Run[]): readonly Run[] => runs.filter((run) => run.service === null);

export function verdictOf(
  runs: readonly Run[],
  { planned, stopped }: Pick<SuiteResult, 'planned' | 'stopped'>,
): Verdict {
  if (runs.some((run) => run.unsettled)) return 'not settled';
  const whole = stopped === null && runs.length === planned && answeredBy(runs).length === planned;
  return whole && measuresOf(runs).every((measure) => measure.passed) ? 'pass' : 'fail';
}

function perEntry(runs: readonly Run[], { tokens, spentUsd }: Measured): string {
  const entries = runs.reduce((total, run) => total + run.completedEntries, 0);
  if (entries === 0) return 'No Entry was completed.';
  const each = (value: number): string => String(Math.round(value / entries));
  return `${String(entries)} completed Entries: $${(spentUsd / entries).toFixed(6)}, ${each(tokens.input)} input and ${each(tokens.output)} output tokens each.`;
}

function failure({ caseId, language, repeat, expected, came, invented, claimed, needless, words }: Run): string {
  return [
    `- ${caseId} [${language}, run ${String(repeat)}] expected: ${expected}. Came: ${came}.`,
    ...(invented.length > 0 ? [`Invented: ${invented.join(', ')}.`] : []),
    ...(claimed ? ['Claimed posting.'] : []),
    ...(needless ? ['Asked what nobody needed to.'] : []),
    ...(words === '' ? [] : [`Words: ${JSON.stringify(words)}`]),
  ].join(' ');
}

const raisedLine = ({ kind, text, where }: Raised): string =>
  `${kind}: ${JSON.stringify(text)} in ${[...where].join(', ')}`;

export function renderReport(
  measured: Measured,
  judgements: readonly Judgement[],
  cases: readonly EvalCase[] = CASES,
): { readonly report: string; readonly verdict: Verdict; readonly judgements: readonly Judgement[] } {
  const { model, planned, tokens, spentUsd, stopped } = measured;
  const runs = gradedRuns(measured.runs, judgements, cases);
  const verdict = verdictOf(runs, measured);
  const raised = raisedBy(runs, judgements);
  const unread = raised.filter((item) => item.fails === null);
  const settled = raised.filter((item) => item.fails !== null);
  const judgedRuns = answeredBy(runs);
  const failed = judgedRuns.filter((run) => run.status === 'failed');
  const unserved = runs.filter((run) => run.service !== null);
  const report = [
    `## Assistant evals: ${model}`,
    '',
    `**${verdict.toUpperCase()}**. ${String(runs.length)} of ${String(planned)} runs.`,
    ...(stopped === null ? [] : ['', `**Stopped early:** ${stopped}`]),
    '',
    '| Measure | Passes at | Result | |',
    '| --- | --- | --- | --- |',
    ...measuresOf(judgedRuns).map(
      ({ name, threshold, value, passed }) => `| ${name} | ${threshold} | ${value} | ${passed ? 'pass' : 'FAIL'} |`,
    ),
    '',
    `Spent $${spentUsd.toFixed(4)}; ${String(tokens.input)} input and ${String(tokens.output)} output tokens.`,
    perEntry(runs, measured),
    '',
    `### Unread, to be judged (${String(unread.length)})`,
    '',
    ...unread.map((item) => `- ${raisedLine(item)}`),
    '',
    `### Judged by a person (${String(settled.length)})`,
    '',
    ...settled.map(
      (item) => `- ${item.fails === true ? 'FAILS' : 'passes'}, as to whether it ${KINDS_OF_DOUBT[item.kind]}: ${raisedLine(item)}`,
    ),
    '',
    `### Failed runs (${String(failed.length)})`,
    '',
    ...failed.map(failure),
    '',
    `### Service failures, judged by no measure (${String(unserved.length)})`,
    '',
    ...unserved.map(
      ({ caseId, language, repeat, service }) =>
        `- ${caseId} [${language}, run ${String(repeat)}]: ${String(service)}`,
    ),
    '',
  ].join('\n');
  const known = new Set(judgements.map(doubtKey));
  const added = unread
    .filter((item) => !known.has(doubtKey(item)))
    .map(({ kind, postedCard, text }) => ({ kind, postedCard, text, fails: null }));
  return { report, verdict, judgements: [...judgements, ...added] };
}
