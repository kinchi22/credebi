import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { assistantReplySchema } from '@repo/contracts';
import { isRecord } from '../read-json-records.ts';
import { CASES, type EvalCase } from './cases.ts';
import { LANGUAGES } from './charts.ts';
import { parseJudgements } from './judgements.ts';
import { renderReport, type Measured, type Verdict } from './report.ts';
import { caseIdOf, fingerprintOf, REPEATS, type RequestOf } from './suite.ts';
import { OUTCOME_FILE, RESULT_FILE } from './summary.ts';

export type EvalsOptions = {
  readonly regrade: boolean;
  readonly directory: string;
  readonly measure: () => Promise<Measured>;
  readonly requestOf: RequestOf;
  readonly cases?: readonly EvalCase[];
};

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

const writeJson = (file: string, value: unknown): void => {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
};

const runName = (caseId: string, language: string, repeat: number): string =>
  `${caseId} ${language} ${String(repeat)}`;

function plannedNames(cases: readonly EvalCase[]): readonly string[] {
  const repeats = Array.from({ length: REPEATS }, (_, index) => index + 1);
  return cases.flatMap((evalCase) =>
    LANGUAGES.flatMap((language) => repeats.map((repeat) => runName(caseIdOf(evalCase), language, repeat))),
  );
}

function storedIn(file: string, fingerprint: string, cases: readonly EvalCase[]): Measured {
  if (!existsSync(file)) throw new Error(`No stored runs to grade in ${file}.`);
  const stored = readJson(file);
  if (!isRecord(stored) || stored['fingerprint'] !== fingerprint) {
    throw new Error('The stored runs were made with another prompt, tools, model or cases.');
  }
  const measured = stored as unknown as Measured;
  const made = measured.runs.map(({ caseId, language, repeat }) => runName(caseId, language, repeat));
  const planned = plannedNames(cases);
  if (JSON.stringify([...made].sort()) !== JSON.stringify([...planned].sort())) {
    throw new Error(`The stored runs are not each case in each Language ${String(REPEATS)} times.`);
  }
  return {
    ...measured,
    planned: planned.length,
    runs: measured.runs.map((run) => ({ ...run, reply: assistantReplySchema.parse(run.reply) })),
  };
}

export async function evals({
  regrade,
  directory,
  measure,
  requestOf,
  cases = CASES,
}: EvalsOptions): Promise<{ readonly report: string; readonly verdict: Verdict; readonly exitCode: 0 | 1 }> {
  const runsFile = path.join(directory, 'runs.json');
  const judgementsFile = path.join(directory, 'judgements.json');
  const fingerprint = fingerprintOf(cases, requestOf);
  const before = existsSync(judgementsFile) ? parseJudgements(readJson(judgementsFile)) : [];
  const measured = regrade ? storedIn(runsFile, fingerprint, cases) : await measure();
  mkdirSync(directory, { recursive: true });
  if (!regrade) writeJson(runsFile, { fingerprint, ...measured });
  const { report, judgements, ...outcome } = renderReport(measured, before, cases);
  writeJson(judgementsFile, judgements);
  writeFileSync(path.join(directory, RESULT_FILE), report);
  writeJson(path.join(directory, OUTCOME_FILE), outcome);
  const { verdict } = outcome;
  const succeeded = regrade ? verdict === 'pass' : verdict !== 'fail';
  return { report, verdict, exitCode: succeeded ? 0 : 1 };
}
