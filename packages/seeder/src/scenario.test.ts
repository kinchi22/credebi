import { describe, expect, it } from 'vitest';
import { isScenarioName, runRecord, seedSubject } from './scenario';

describe('seedSubject', () => {
  it.each(['en', 'ko', 'ja'] as const)('names the Empty Seed User of %s', (language) => {
    expect(seedSubject('empty', language)).toBe(`seed-empty-${language}`);
  });
});

describe('isScenarioName', () => {
  it('knows Empty and nothing inherited from an object', () => {
    expect(isScenarioName('empty')).toBe(true);
    expect(isScenarioName('toString')).toBe(false);
    expect(isScenarioName('typical')).toBe(false);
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
