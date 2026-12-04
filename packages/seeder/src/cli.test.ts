import { describe, expect, it } from 'vitest';
import { formatReport, parseRequest } from './cli';

describe('parseRequest', () => {
  it('names the Scenario with the fixed seed and English when nothing else is given', () => {
    expect(parseRequest(['empty'])).toEqual({
      ok: true,
      value: { scenario: 'empty', seed: 1, referenceDate: undefined, language: 'en' },
    });
  });

  it('takes a seed, a reference date and a Language', () => {
    expect(parseRequest(['empty', '--seed', '42', '--date', '2026-02-28', '--locale', 'ko'])).toEqual({
      ok: true,
      value: { scenario: 'empty', seed: 42, referenceDate: '2026-02-28', language: 'ko' },
    });
  });

  it.each([
    ['no Scenario', []],
    ['an unknown Scenario', ['typical']],
    ['two Scenarios', ['empty', 'empty']],
    ['a seed that is not an integer', ['empty', '--seed', '1.5']],
    ['an empty seed', ['empty', '--seed', '']],
    ['a seed that is words', ['empty', '--seed', 'abc']],
    ['a Language the app lacks', ['empty', '--locale', 'fr']],
    ['an option it does not have', ['empty', '--reset']],
  ])('refuses %s, and shows the usage', (_name, argv) => {
    const result = parseRequest(argv);

    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.code).toBe('INVALID_INPUT');
    expect(!result.ok && result.error.message).toContain('Usage: pnpm db:seed <empty>');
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

    expect(text).toContain('already exists. Nothing was written.');
  });
});
