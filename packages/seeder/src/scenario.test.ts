import { describe, expect, it } from 'vitest';
import {
  differences,
  isScenarioName,
  parseRunRecord,
  runRecord,
  seedSubject,
  type RunParameters,
} from './scenario';

describe('seedSubject', () => {
  it.each(['en', 'ko', 'ja'] as const)('names the Empty Seed User of %s', (language) => {
    expect(seedSubject('empty', language)).toBe(`seed-empty-${language}`);
  });
});

describe('isScenarioName', () => {
  it('knows Empty and Typical and nothing inherited from an object', () => {
    expect(isScenarioName('empty')).toBe(true);
    expect(isScenarioName('typical')).toBe(true);
    expect(isScenarioName('complex')).toBe(true);
    expect(isScenarioName('large')).toBe(true);
    expect(isScenarioName('toString')).toBe(false);
    expect(isScenarioName('atypical')).toBe(false);
  });
});

describe('runRecord', () => {
  it('holds the five values that fix a run', () => {
    const record = runRecord({
      scenario: 'empty',
      version: 1,
      seed: 3,
      referenceDate: '2026-12-04',
      language: 'ko',
    });

    expect(JSON.parse(record)).toEqual({
      scenario: 'empty',
      version: 1,
      seed: 3,
      referenceDate: '2026-12-04',
      language: 'ko',
    });
  });
});

const PARAMETERS: RunParameters = {
  scenario: 'empty',
  version: 1,
  seed: 3,
  referenceDate: '2026-12-04',
  language: 'ko',
};

const LARGE_VOLUME = { months: 120, accounts: 200, entries: 50000 };

const LARGE: RunParameters = { ...PARAMETERS, scenario: 'large', volume: LARGE_VOLUME };

describe('parseRunRecord', () => {
  it('reads back the volume of a Large run', () => {
    expect(parseRunRecord(runRecord(LARGE))).toEqual(LARGE);
  });

  it.each([
    ['a Large run with no volume', JSON.stringify({ ...LARGE, volume: undefined })],
    ['a Large run with a volume that is text', JSON.stringify({ ...LARGE, volume: 'big' })],
    ['a Large run with a fractional volume', JSON.stringify({ ...LARGE, volume: { ...LARGE_VOLUME, months: 1.5 } })],
    ['a Large run with a missing figure', JSON.stringify({ ...LARGE, volume: { months: 120, accounts: 200 } })],
    ['a Large run with a volume outside the limits', JSON.stringify({ ...LARGE, volume: { ...LARGE_VOLUME, months: 5 } })],
    ['a volume on a Scenario that has none', JSON.stringify({ ...PARAMETERS, volume: LARGE_VOLUME })],
  ])('reads %s as no run record', (_name, text) => {
    expect(parseRunRecord(text)).toBeUndefined();
  });

  it('reads back what runRecord wrote', () => {
    expect(parseRunRecord(runRecord(PARAMETERS))).toEqual(PARAMETERS);
  });

  it.each([
    ['no name', null],
    ['text that is not JSON', 'Alice'],
    ['JSON that is not an object', '7'],
    ['null', 'null'],
    ['another Scenario', JSON.stringify({ ...PARAMETERS, scenario: 'atypical' })],
    ['a missing version', JSON.stringify({ ...PARAMETERS, version: undefined })],
    ['a fractional seed', JSON.stringify({ ...PARAMETERS, seed: 1.5 })],
    ['a seed that is text', JSON.stringify({ ...PARAMETERS, seed: '3' })],
    ['a missing date', JSON.stringify({ ...PARAMETERS, referenceDate: undefined })],
    ['a date that is not a calendar day', JSON.stringify({ ...PARAMETERS, referenceDate: '2026-02-30' })],
    ['a date that is not a date', JSON.stringify({ ...PARAMETERS, referenceDate: 'soon' })],
    ['a date that is a number', JSON.stringify({ ...PARAMETERS, referenceDate: 20261204 })],
    ['a Language the app lacks', JSON.stringify({ ...PARAMETERS, language: 'fr' })],
  ])('reads %s as no run record', (_name, text) => {
    expect(parseRunRecord(text)).toBeUndefined();
  });
});

describe('differences', () => {
  it('names each part of a volume that differs, after the five values', () => {
    expect(
      differences(LARGE, { ...LARGE, seed: 4, volume: { months: 120, accounts: 300, entries: 60000 } }),
    ).toEqual([
      'seed: stored 3, requested 4',
      'accounts: stored 200, requested 300',
      'entries: stored 50000, requested 60000',
    ]);
  });

  it('is empty for an equal volume', () => {
    expect(differences(LARGE, { ...LARGE, volume: { ...LARGE_VOLUME } })).toEqual([]);
  });

  it('is empty for equal parameters', () => {
    expect(differences(PARAMETERS, { ...PARAMETERS })).toEqual([]);
  });

  it('names each value that differs, stored first, and no other', () => {
    expect(
      differences(PARAMETERS, {
        ...PARAMETERS,
        version: 2,
        seed: 4,
        referenceDate: '2027-01-01',
        language: 'ja',
      }),
    ).toEqual([
      'version: stored 1, requested 2',
      'seed: stored 3, requested 4',
      'referenceDate: stored 2026-12-04, requested 2027-01-01',
      'language: stored ko, requested ja',
    ]);
  });
});
