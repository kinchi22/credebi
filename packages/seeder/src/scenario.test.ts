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

describe('parseRunRecord', () => {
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
