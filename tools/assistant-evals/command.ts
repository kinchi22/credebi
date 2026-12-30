import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { assistantReplySchema } from '@repo/contracts';
import { type EvalCase } from './cases.ts';
import { parseJudgements } from './judgements.ts';
import { renderReport, type Measured, type Verdict } from './report.ts';

function storedIn(file: string): Measured {
  const stored = readJson(file) as Measured;
  return { ...stored, runs: stored.runs.map((run) => ({ ...run, reply: assistantReplySchema.parse(run.reply) })) };
}

export type EvalsOptions = {
  readonly regrade: boolean;
  readonly directory: string;
  readonly measure: () => Promise<Measured>;
  readonly cases?: readonly EvalCase[];
};

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

const writeJson = (file: string, value: unknown): void => {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
};

export async function evals({
  regrade,
  directory,
  measure,
  cases,
}: EvalsOptions): Promise<{ readonly report: string; readonly verdict: Verdict }> {
  const runsFile = path.join(directory, 'runs.json');
  const judgementsFile = path.join(directory, 'judgements.json');
  const measured = regrade ? storedIn(runsFile) : await measure();
  mkdirSync(directory, { recursive: true });
  if (!regrade) writeJson(runsFile, measured);
  const before = existsSync(judgementsFile) ? parseJudgements(readJson(judgementsFile)) : [];
  const { report, verdict, judgements } = renderReport(measured, before, cases);
  writeJson(judgementsFile, judgements);
  writeFileSync(path.join(directory, 'result.md'), report);
  return { report, verdict };
}
