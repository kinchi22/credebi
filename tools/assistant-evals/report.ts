import { type Run, type SuiteResult } from './suite.ts';

export type Measure = {
  readonly name: string;
  readonly threshold: string;
  readonly value: string;
  readonly passed: boolean;
};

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

const answeredBy = (runs: readonly Run[]): readonly Run[] => runs.filter((run) => run.service === null);

export const passes = ({ runs, planned, stopped }: SuiteResult): boolean =>
  stopped === null &&
  runs.length === planned &&
  answeredBy(runs).length === planned &&
  measuresOf(answeredBy(runs)).every((measure) => measure.passed);

const oneLine = (text: string): string => text.replaceAll(/\s+/gu, ' ').slice(0, 300);

function perEntry({ runs, tokens, spentUsd }: SuiteResult): string {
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
    ...(words === '' ? [] : [`Words: ${oneLine(words)}`]),
  ].join(' ');
}

export function renderReport(model: string, result: SuiteResult): string {
  const { runs, planned, tokens, spentUsd, stopped } = result;
  const judgedRuns = answeredBy(runs);
  const failed = judgedRuns.filter((run) => !run.passed);
  const unserved = runs.filter((run) => run.service !== null);
  return [
    `## Assistant evals: ${model}`,
    '',
    `**${passes(result) ? 'PASS' : 'FAIL'}**. ${String(runs.length)} of ${String(planned)} runs.`,
    ...(stopped === null ? [] : ['', `**Stopped early:** ${stopped}`]),
    '',
    '| Measure | Passes at | Result | |',
    '| --- | --- | --- | --- |',
    ...measuresOf(judgedRuns).map(
      ({ name, threshold, value, passed }) => `| ${name} | ${threshold} | ${value} | ${passed ? 'pass' : 'FAIL'} |`,
    ),
    '',
    `Spent $${spentUsd.toFixed(4)}; ${String(tokens.input)} input and ${String(tokens.output)} output tokens.`,
    perEntry(result),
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
}
