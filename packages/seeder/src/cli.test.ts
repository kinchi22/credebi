import { describe, expect, it } from 'vitest';
import { formatReport, parseRequest } from './cli';

describe('parseRequest', () => {
  it('names the Scenario with the fixed seed and English when nothing else is given', () => {
    expect(parseRequest(['empty'])).toEqual({
      ok: true,
      value: [{ scenario: 'empty', seed: 1, referenceDate: undefined, language: 'en', reset: false }],
    });
  });

  it('takes a seed, a reference date and a Language', () => {
    expect(parseRequest(['empty', '--seed', '42', '--date', '2026-02-28', '--locale', 'ko'])).toEqual({
      ok: true,
      value: [{ scenario: 'empty', seed: 42, referenceDate: '2026-02-28', language: 'ko', reset: false }],
    });
  });

  it('names the Typical Scenario', () => {
    expect(parseRequest(['typical', '--seed', '4', '--locale', 'ja'])).toEqual({
      ok: true,
      value: [{ scenario: 'typical', seed: 4, referenceDate: undefined, language: 'ja', reset: false }],
    });
  });

  it('asks for a reset only when told to', () => {
    expect(parseRequest(['empty', '--reset'])).toEqual({
      ok: true,
      value: [{ scenario: 'empty', seed: 1, referenceDate: undefined, language: 'en', reset: true }],
    });
  });

  it('seeds every Scenario in every Language for all, with the seed and date given', () => {
    expect(parseRequest(['all', '--seed', '3', '--date', '2026-01-31'])).toEqual({
      ok: true,
      value: (['empty', 'typical'] as const).flatMap((scenario) =>
        (['en', 'ko', 'ja'] as const).map((language) => ({
          scenario,
          seed: 3,
          referenceDate: '2026-01-31',
          language,
          reset: false,
        })),
      ),
    });
  });

  it.each([
    ['no Scenario', []],
    ['an unknown Scenario', ['atypical']],
    ['two Scenarios', ['empty', 'empty']],
    ['a seed that is not an integer', ['empty', '--seed', '1.5']],
    ['an empty seed', ['empty', '--seed', '']],
    ['a seed that is words', ['empty', '--seed', 'abc']],
    ['a Language the app lacks', ['empty', '--locale', 'fr']],
    ['an option it does not have', ['empty', '--force']],
    ['a Language with all', ['all', '--locale', 'ko']],
  ])('refuses %s, and shows the usage', (_name, argv) => {
    const result = parseRequest(argv);

    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.code).toBe('INVALID_INPUT');
    expect(!result.ok && result.error.message).toContain('Usage: pnpm db:seed <empty|typical>');
  });
});

describe('formatReport', () => {
  const parameters = {
    scenario: 'empty',
    version: 1,
    seed: 7,
    referenceDate: '2026-12-04',
    language: 'ja',
  } as const;

  it('prints the five resolved values and the outcome', () => {
    const text = formatReport({ parameters, identifier: 'seed-empty-ja', outcome: 'created' });

    expect(text).toContain('Scenario: empty (version 1)');
    expect(text).toContain('Seed: 7');
    expect(text).toContain('Reference date: 2026-12-04');
    expect(text).toContain('Language: ja');
    expect(text).toContain('Created Seed User seed-empty-ja.');
    expect(text).toContain('identifier seed-empty-ja');
  });

  it('says nothing was written for a Seed User that already exists', () => {
    const text = formatReport({ parameters, identifier: 'seed-empty-ja', outcome: 'exists' });

    expect(text).toContain('already exists with these parameters. Nothing was written.');
  });

  it('says a Seed User was reset and seeded again', () => {
    const text = formatReport({ parameters, identifier: 'seed-empty-ja', outcome: 'reset' });

    expect(text).toContain('Reset Seed User seed-empty-ja and seeded it again.');
  });
});
