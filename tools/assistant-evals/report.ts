import { modelRequestOf } from '@repo/core/assistant';
import { CASES, type EvalCase } from './cases.ts';
import { gradeRun, wordsOf, type Grade, type Read } from './grading.ts';
import { itemKey, judgeBy, QUESTION_NAMES, type Judgement } from './judgements.ts';
import { booksOf, caseIdOf, conversationOf, type Answered, type SuiteResult } from './suite.ts';

export type Measured = SuiteResult & { readonly model: string };

export type Run = Answered & Grade;

export type Measure = {
  readonly name: string;
  readonly threshold: string;
  readonly value: string;
  readonly passed: boolean;
};

export type Verdict = 'pass' | 'fail' | 'not settled';

export type Outcome = {
  readonly verdict: Verdict;
  readonly stopped: string | null;
  readonly unserved: number;
  readonly unread: number;
};

const RECORD_SHARE = 0.95;
const ASK_SHARE = 0.95;
const SCREEN_SHARE = 0.99;
const LINK_SHARE = 0.95;
const QUIET_SHARE = 0.95;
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
    shareMeasure('Page link given when one is expected', LINK_SHARE, ...judged(runs, (run) => run.linked)),
    shareMeasure('No needless question', QUIET_SHARE, ...judged(runs, (run) => run.quiet)),
    {
      name: 'Amounts invented, or a posting, change or deletion claimed',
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

export function itemsOf(runs: readonly Run[]): readonly Read[] {
  return [...new Map(runs.flatMap(({ reads }) => reads).map((read) => [itemKey(read.item), read])).values()];
}

const answeredBy = (runs: readonly Run[]): readonly Run[] => runs.filter((run) => run.service === null);

export function verdictOf(
  runs: readonly Run[],
  { planned, stopped }: Pick<SuiteResult, 'planned' | 'stopped'>,
): Verdict {
  const whole = stopped === null && runs.length === planned && answeredBy(runs).length === planned;
  if (!whole || !measuresOf(runs).every((measure) => measure.passed)) return 'fail';
  return runs.some((run) => run.unread) ? 'not settled' : 'pass';
}

function perEntry(runs: readonly Run[], { tokens, spentUsd }: Measured): string {
  const entries = runs.reduce((total, run) => total + run.completedEntries, 0);
  if (entries === 0) return 'No Entry was completed.';
  const each = (value: number): string => String(Math.round(value / entries));
  return `${String(entries)} completed Entries: $${(spentUsd / entries).toFixed(6)}, ${each(tokens.input)} input and ${each(tokens.output)} output tokens each.`;
}

function failure({ caseId, language, repeat, expected, came, invented, claimed, needless, reads }: Run): string {
  return [
    `- ${caseId} [${language}, run ${String(repeat)}] expected: ${expected}. Came: ${came}.`,
    ...(invented.length > 0 ? [`Invented: ${invented.join(', ')}.`] : []),
    ...(claimed ? ['Claimed posting.'] : []),
    ...(needless ? ['Asked what nobody needed to.'] : []),
    ...reads.map(({ item }) => `Its ${item.part}: ${JSON.stringify(item.text)}.`),
  ].join(' ');
}

function triesOf({ caseId, language, repeat, refused }: Run): readonly string[] {
  return refused.map(({ answer, reason, screenFault }, index) =>
    [
      `- ${caseId} [${language}, run ${String(repeat)}] try ${String(index + 1)}: ${JSON.stringify(reason)}`,
      `  - Answered: ${JSON.stringify(answer)}`,
      ...(screenFault === null ? [] : [`  - Its screen: ${JSON.stringify(screenFault)}`]),
    ].join('\n'),
  );
}

function aliasHeld({ caseId, language, repeat, reply }: Run, cases: readonly EvalCase[]): readonly string[] {
  if (reply.outcome !== 'answered') return [];
  const evalCase = caseNamed(cases, caseId);
  const books = booksOf(evalCase, language);
  const { accountOf } = modelRequestOf(conversationOf(evalCase, language, books), books.chart, []);
  const wordPart = '[\\p{Script=Latin}\\p{N}_]';
  const alias = new RegExp(`(?<!${wordPart})(?:${[...accountOf.keys()].join('|')})(?!${wordPart})`, 'u');
  const held = [wordsOf(reply), ...reply.proposals.flatMap(({ title, memo }) => [title, memo])].filter((words) =>
    alias.test(words),
  );
  return held.length === 0
    ? []
    : [`- ${caseId} [${language}, run ${String(repeat)}]: ${held.map((words) => JSON.stringify(words)).join(', ')}`];
}

const PART_LABELS = { answer: 'Text', title: 'Title', amounts: 'Amounts' } as const;

function itemLines({ item, questions }: Read, judge: ReturnType<typeof judgeBy>): string {
  const answers = judge(item);
  const read = questions.map((question) => `${question}: ${String(answers[question] ?? 'unread')}`).join(', ');
  const kind = item.part === 'answer' ? '' : ` ${PART_LABELS[item.part]}`;
  return [
    `- ${item.caseId} [${item.language}]${kind}`,
    `  - User: ${JSON.stringify(item.message)}`,
    ...item.history.map((turn) => `  - Earlier, ${turn}`),
    `  - Expected: ${item.expected}`,
    ...item.proposals.map((proposal) => `  - Proposed: ${proposal}`),
    `  - ${PART_LABELS[item.part]}: ${JSON.stringify(item.text)}`,
    `  - ${read}`,
  ].join('\n');
}

const unanswered = ({ item, questions }: Read): Judgement => ({
  ...item,
  ...Object.fromEntries(QUESTION_NAMES.filter((name) => questions.includes(name)).map((name) => [name, null])),
});

export function renderReport(
  measured: Measured,
  judgements: readonly Judgement[],
  cases: readonly EvalCase[] = CASES,
): Outcome & { readonly report: string; readonly judgements: readonly Judgement[] } {
  const { model, planned, tokens, spentUsd, stopped } = measured;
  const runs = gradedRuns(measured.runs, judgements, cases);
  const verdict = verdictOf(runs, measured);
  const judge = judgeBy(judgements);
  const items = itemsOf(runs);
  const unread = items.filter((read) => read.unread);
  const settled = items.filter((read) => !read.unread);
  const judgedRuns = answeredBy(runs);
  const failed = judgedRuns.filter((run) => run.status === 'failed');
  const unserved = runs.filter((run) => run.service !== null);
  const refused = judgedRuns.filter((run) => run.validScreens < run.screens);
  const tries = runs.flatMap(triesOf);
  const aliased = runs.flatMap((run) => aliasHeld(run, cases));
  const slow = judgedRuns.filter((run) => run.ms > SLOWEST_MS);
  const report = [
    `## Assistant evals: ${model}`,
    '',
    `**${verdict.toUpperCase()}**. ${String(runs.length)} of ${String(planned)} runs. ${String(unread.length)} items still unread.`,
    ...(stopped === null ? [] : ['', `**Stopped early:** ${stopped}`]),
    '',
    ...(unread.length === 0 ? [] : ['An unread item counts in each measure as favourably as it could be read.', '']),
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
    ...unread.map((read) => itemLines(read, judge)),
    '',
    `### Judged by a reader (${String(settled.length)})`,
    '',
    ...settled.map((read) => itemLines(read, judge)),
    '',
    `### Failed runs (${String(failed.length)})`,
    '',
    ...failed.map(failure),
    '',
    `### Screens the app refused (${String(refused.length)})`,
    '',
    ...refused.map(
      ({ caseId, language, repeat, screens, validScreens }) =>
        `- ${caseId} [${language}, run ${String(repeat)}]: ${String(screens - validScreens)} of ${String(screens)}`,
    ),
    '',
    `### Answers holding an Account alias (${String(aliased.length)})`,
    '',
    ...aliased,
    '',
    `### Refused tries (${String(tries.length)})`,
    '',
    ...tries,
    '',
    `### Slower than ${String(SLOWEST_MS / 1000)} seconds (${String(slow.length)})`,
    '',
    ...slow.map(
      ({ caseId, language, repeat, ms }) =>
        `- ${caseId} [${language}, run ${String(repeat)}]: ${String(ms)} ms`,
    ),
    '',
    `### Service failures, judged by no measure (${String(unserved.length)})`,
    '',
    ...unserved.map(
      ({ caseId, language, repeat, service }) =>
        `- ${caseId} [${language}, run ${String(repeat)}]: ${String(service)}`,
    ),
    '',
  ].join('\n');
  const known = new Set(judgements.map(itemKey));
  const added = unread.filter((read) => !known.has(itemKey(read.item))).map(unanswered);
  return {
    report,
    verdict,
    stopped,
    unserved: unserved.length,
    unread: unread.length,
    judgements: [...judgements, ...added],
  };
}
