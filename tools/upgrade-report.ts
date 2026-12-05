import { MIGRATIONS_ROOT } from './find-pending-migrations.ts';

export const UPGRADE_SEED = 1;

export const UPGRADE_REFERENCE_DATE = '2026-01-15';

export type Plan = {
  readonly run: boolean;
  readonly reason: string;
};

export function plan(changed: readonly string[]): Plan {
  const migrations = changed.filter((file) => file.startsWith(MIGRATIONS_ROOT));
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

export type BaseStep = 'install' | 'migration' | 'seed';

export type StepOutcome =
  | {
      readonly half: 'base';
      readonly step: BaseStep;
      readonly status: number;
      readonly output: string;
    }
  | {
      readonly half: 'head';
      readonly migration: string;
      readonly status: number;
      readonly output: string;
    };

export type Parameters = {
  readonly base: string;
  readonly head: string;
  readonly seed: number;
  readonly referenceDate: string;
};

export type Report = {
  readonly passed: boolean;
  readonly text: string;
};

const TAIL_CHARACTERS = 4000;

const tail = (output: string): string => output.trim().slice(-TAIL_CHARACTERS);

export function describeParameters(parameters: Parameters): string {
  return [
    `Base commit: ${parameters.base}`,
    `Head commit: ${parameters.head}`,
    `Seed: ${String(parameters.seed)}`,
    `Reference date: ${parameters.referenceDate}`,
    'Scenarios: every routine Scenario, seeded by the base commit in every Language',
  ].join('\n');
}

const describeFailure = (outcome: StepOutcome): string =>
  outcome.half === 'base'
    ? `The base half failed at its ${outcome.step}, so the head's migrations were not tried.\n${tail(outcome.output)}`
    : `The head migration ${outcome.migration} failed.\n${tail(outcome.output)}`;

export function summarize(outcomes: readonly StepOutcome[]): Report {
  const failure = outcomes.find((outcome) => outcome.status !== 0);
  if (failure !== undefined) {
    return { passed: false, text: `Migration upgrade FAILED. ${describeFailure(failure)}` };
  }
  const migrations = outcomes.flatMap((outcome) => (outcome.half === 'head' ? [outcome.migration] : []));
  return {
    passed: true,
    text:
      migrations.length === 0
        ? 'Migration upgrade passed: the base half succeeded and the head had no pending migration to apply.'
        : `Migration upgrade passed: applied ${migrations.join(', ')} to the seeded books.`,
  };
}
