import { describe, expect, it } from 'vitest';
import {
  describeParameters,
  plan,
  summarize,
  UPGRADE_REFERENCE_DATE,
  UPGRADE_SEED,
  type StepOutcome,
} from '../upgrade-report';

const base = (step: 'install' | 'migration' | 'seed', status: number, output = ''): StepOutcome => ({
  half: 'base',
  step,
  status,
  output,
});

const head = (migration: string, status: number, output = ''): StepOutcome => ({
  half: 'head',
  migration,
  status,
  output,
});

describe('plan', () => {
  it('passes at once when nothing under the migrations folder differs', () => {
    expect(plan(['apps/web/app/page.tsx', 'packages/db/src/schema.ts']).run).toBe(false);
    expect(plan([]).run).toBe(false);
  });

  it('runs for a new migration or a changed journal', () => {
    expect(plan(['packages/db/drizzle/0016_new.sql']).run).toBe(true);
    expect(plan(['packages/db/drizzle/meta/_journal.json']).run).toBe(true);
  });

  it('does not run for a path that only starts like the migrations folder', () => {
    expect(plan(['packages/db/drizzle-kit/config.ts', 'packages/db/drizzle.config.ts']).run).toBe(false);
  });

  it('names the files that made it run', () => {
    expect(plan(['packages/db/drizzle/0016_new.sql']).reason).toContain('0016_new.sql');
  });
});

describe('summarize', () => {
  it('passes when every step succeeded', () => {
    const report = summarize([base('install', 0), base('migration', 0), base('seed', 0), head('0016_new', 0)]);

    expect(report.passed).toBe(true);
    expect(report.text).toContain('0016_new');
  });

  it('passes with no head migration to apply', () => {
    expect(summarize([base('install', 0), base('migration', 0), base('seed', 0)]).passed).toBe(true);
  });

  it.each(['install', 'migration', 'seed'] as const)('says the base half failed at its %s', (step) => {
    const report = summarize([base('install', 0), base(step, 1, 'the base broke')]);

    expect(report.passed).toBe(false);
    expect(report.text).toContain('base half failed');
    expect(report.text).toContain(step);
    expect(report.text).toContain('the base broke');
  });

  it('names the head migration that failed and its error', () => {
    const report = summarize([
      base('install', 0),
      base('migration', 0),
      base('seed', 0),
      head('0016_ok', 0),
      head('0017_bad', 3, 'column "x" contains null values'),
    ]);

    expect(report.passed).toBe(false);
    expect(report.text).toContain('0017_bad');
    expect(report.text).toContain('column "x" contains null values');
    expect(report.text).not.toContain('base half failed');
    expect(report.text).not.toContain('0016_ok');
  });

  it('reports the first failure when several steps failed', () => {
    const report = summarize([base('install', 1, 'first'), base('seed', 1, 'second')]);

    expect(report.text).toContain('first');
    expect(report.text).not.toContain('second');
  });

  it('keeps the end of a long error, where the cause is', () => {
    const report = summarize([head('0017_bad', 1, `${'x'.repeat(10_000)}the cause`)]);

    expect(report.text).toContain('the cause');
    expect(report.text.length).toBeLessThan(5000);
  });
});

describe('describeParameters', () => {
  it('prints what a failure needs to be reproduced', () => {
    const text = describeParameters({
      base: 'a'.repeat(40),
      head: 'b'.repeat(40),
      seed: UPGRADE_SEED,
      referenceDate: UPGRADE_REFERENCE_DATE,
    });

    expect(text).toContain('a'.repeat(40));
    expect(text).toContain('b'.repeat(40));
    expect(text).toContain('Seed: 1');
    expect(text).toContain('Reference date: 2026-01-15');
  });
});
