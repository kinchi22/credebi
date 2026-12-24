import { describe, expect, it } from 'vitest';
import { positiveIntegerFromEnv } from '../positive-integer-env';

describe('a positive whole number read from the environment', () => {
  it('is undefined when the variable is unset or empty', () => {
    expect(positiveIntegerFromEnv({}, 'X')).toBeUndefined();
    expect(positiveIntegerFromEnv({ X: '' }, 'X')).toBeUndefined();
  });

  it('is the number the variable holds', () => {
    expect(positiveIntegerFromEnv({ X: '3' }, 'X')).toBe(3);
  });

  it.each(['abc', '0', '-1', '1.5', '2s', ' 2'])('refuses "%s", naming the variable', (value) => {
    expect(() => positiveIntegerFromEnv({ X: value }, 'X')).toThrow(/^X must be/);
  });
});
