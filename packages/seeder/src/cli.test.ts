import { describe, expect, it } from 'vitest';
import { EDGE_PARTS } from './edge-catalog';
import { VOCABULARY } from './vocabulary';
import { formatReport, parseRequest, printCatalog } from './cli';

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

  it('names the Complex Scenario', () => {
    expect(parseRequest(['complex', '--locale', 'ko'])).toEqual({
      ok: true,
      value: [{ scenario: 'complex', seed: 1, referenceDate: undefined, language: 'ko', reset: false }],
    });
  });

  it('names the Large Scenario with the illustrative volume when none is given', () => {
    expect(parseRequest(['large'])).toEqual({
      ok: true,
      value: [
        {
          scenario: 'large',
          seed: 1,
          referenceDate: undefined,
          language: 'en',
          reset: false,
          volume: { months: 120, accounts: 200, entries: 50000 },
        },
      ],
    });
  });

  it('takes the months, Accounts and Entries of a Large run, and fills what is left out', () => {
    expect(parseRequest(['large', '--months', '36', '--entries', '9000', '--seed', '2'])).toEqual({
      ok: true,
      value: [
        {
          scenario: 'large',
          seed: 2,
          referenceDate: undefined,
          language: 'en',
          reset: false,
          volume: { months: 36, accounts: 200, entries: 9000 },
        },
      ],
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
      value: (['empty', 'typical', 'edge', 'complex'] as const).flatMap((scenario) =>
        (['en', 'ko', 'ja'] as const).flatMap((language) =>
          [undefined, ...EDGE_PARTS]
            .filter((part) => scenario === 'edge' || part === undefined)
            .map((part) => ({
              scenario,
              seed: 3,
              referenceDate: '2026-01-31',
              language,
              reset: false,
              ...(part === undefined ? {} : { part }),
            })),
        ),
      ),
    });
  });

  it('seeds the shared Seed User of the Edge Cases Scenario and each Seed User of a Case of its own', () => {
    expect(parseRequest(['edge', '--locale', 'ko'])).toEqual({
      ok: true,
      value: [undefined, ...EDGE_PARTS].map((part) => ({
        scenario: 'edge',
        seed: 1,
        referenceDate: undefined,
        language: 'ko',
        reset: false,
        ...(part === undefined ? {} : { part }),
      })),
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
    ['a volume with another Scenario', ['typical', '--months', '24']],
    ['a volume with all', ['all', '--entries', '9000']],
    ['months that are not a number', ['large', '--months', 'many']],
    ['an empty number of Accounts', ['large', '--accounts', '']],
    ['too few Entries for the months', ['large', '--months', '120', '--entries', '2000']],
    ['too few Accounts', ['large', '--accounts', '10']],
  ])('refuses %s, and shows the usage', (_name, argv) => {
    const result = parseRequest(argv);

    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.code).toBe('INVALID_INPUT');
    expect(!result.ok && result.error.message).toContain('Usage: pnpm db:seed <empty|typical|edge|complex|large>');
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
    const text = formatReport({ parameters, identifier: 'seed-empty-ja', outcome: 'created', ids: new Map() });

    expect(text).toContain('Scenario: empty (version 1)');
    expect(text).toContain('Seed: 7');
    expect(text).toContain('Reference date: 2026-12-04');
    expect(text).toContain('Language: ja');
    expect(text).toContain('Created Seed User seed-empty-ja.');
    expect(text).toContain('identifier seed-empty-ja');
  });

  it('prints the volume of a Large run', () => {
    const text = formatReport({
      parameters: { ...parameters, scenario: 'large', volume: { months: 120, accounts: 200, entries: 50000 } },
      identifier: 'seed-large-ja',
      outcome: 'created',
      ids: new Map(),
    });

    expect(text).toContain('Volume: 120 months, 200 Accounts, 50000 Entries');
  });

  it('prints no volume for a Scenario that has none', () => {
    const text = formatReport({ parameters, identifier: 'seed-empty-ja', outcome: 'created', ids: new Map() });

    expect(text).not.toContain('Volume');
  });

  it('says nothing was written for a Seed User that already exists', () => {
    const text = formatReport({ parameters, identifier: 'seed-empty-ja', outcome: 'exists' });

    expect(text).toContain('already exists with these parameters. Nothing was written.');
  });

  it('says a Seed User was reset and seeded again', () => {
    const text = formatReport({ parameters, identifier: 'seed-empty-ja', outcome: 'reset', ids: new Map() });

    expect(text).toContain('Reset Seed User seed-empty-ja and seeded it again.');
  });
});

describe('printCatalog', () => {
  it('prints every Scenario with its version, then every Case with its data and expected results', () => {
    const result = printCatalog(['--date', '2026-12-04'], '2020-01-01');

    expect(result.ok).toBe(true);
    const text = result.ok ? result.value : '';
    expect(text).toContain(
      'Scenarios\n  empty (version 2)\n  typical (version 8)\n  edge (version 13)\n  complex (version 6)\n  large (version 3)',
    );
    expect(text).toContain('reference date 2026-12-04, Language en, seed 1');
    expect(text).toContain('\nleap-day\n');
    expect(text).toContain('Seed User: seed-edge-large-amounts-en');
    expect(text).toContain('Expected:');
  });

  it.each([
    'blank-amount-template',
    'ended-account-template',
    'removed-account-template',
    'several-lines-template',
    'entry-template-limit',
  ])('prints the Case %s with its frequent entries and what is expected of them', (id) => {
    const result = printCatalog(['--date', '2026-12-04'], '2020-01-01');
    const text = result.ok ? result.value : '';
    const printed = text.slice(text.indexOf(`\n${id}\n`));

    expect(printed).toContain('Frequent entries:');
    expect(printed.slice(0, printed.indexOf('\n\n', 1))).toContain('  Expected:\n    Frequent entries');
  });

  it('prints the Seed User the limit of frequent entries has of its own', () => {
    const result = printCatalog(['--locale', 'ja'], '2026-12-04');

    expect(result.ok && result.value).toContain('Seed User: seed-edge-entry-template-limit-ja');
  });

  it('counts its days from today when no reference date is given', () => {
    const result = printCatalog([], '2030-06-15');

    expect(result.ok && result.value).toContain('reference date 2030-06-15');
    expect(result.ok && result.value).toContain('2030-06-16');
  });

  it('words the Cases in the Language asked for', () => {
    const result = printCatalog(['--locale', 'ko'], '2026-12-04');

    expect(result.ok && result.value).toContain('seed-edge-ko');
    expect(result.ok && result.value).toContain(VOCABULARY.ko.edge.leapLunch);
  });

  it.each([
    ['a volume', ['--months', '24']],
    ['a Scenario', ['edge']],
    ['a reset', ['--reset']],
    ['a date that is not a day', ['--date', '2026-02-30']],
    ['a Language the app lacks', ['--locale', 'fr']],
  ])('refuses %s', (_name, argv) => {
    const result = printCatalog(argv, '2026-12-04');

    expect(result.ok).toBe(false);
  });
});
