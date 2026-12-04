import { describe, expect, it } from 'vitest';
import { createRandom } from './random';

const draws = (seed: number, count = 20): number[] => {
  const random = createRandom(seed);
  return Array.from({ length: count }, () => random.int(0, 1_000_000));
};

describe('createRandom', () => {
  it('gives the same sequence for the same seed', () => {
    expect(draws(7)).toEqual(draws(7));
  });

  it.each([
    [1, 2],
    [0, 1],
    [-1, 1],
    [2 ** 32, 0],
    [2 ** 40, 2 ** 40 + 1],
  ])('gives seeds %i and %i different sequences', (first, second) => {
    expect(draws(first)).not.toEqual(draws(second));
  });

  it('picks the first, the middle and the last of a list, never the same one forever', () => {
    const random = createRandom(8);
    const picked = Array.from({ length: 300 }, () => random.pick(['a', 'b', 'c', 'd']));

    expect(new Set(picked)).toEqual(new Set(['a', 'b', 'c', 'd']));
    expect(random.pick(['only'])).toBe('only');
  });

  it('draws integers within both bounds, and reaches both', () => {
    const random = createRandom(3);
    const seen = new Set(Array.from({ length: 400 }, () => random.int(5, 8)));

    expect(seen).toEqual(new Set([5, 6, 7, 8]));
  });

  it('returns the one value of a range of one', () => {
    expect(createRandom(9).int(4, 4)).toBe(4);
  });

  it('answers a chance of zero never and a chance of one always', () => {
    const random = createRandom(4);
    const never = Array.from({ length: 200 }, () => random.chance(0));
    const always = Array.from({ length: 200 }, () => random.chance(1));

    expect(never.some(Boolean)).toBe(false);
    expect(always.every(Boolean)).toBe(true);
  });

  it('answers a chance near its probability', () => {
    const random = createRandom(11);
    const hits = Array.from({ length: 4000 }, () => random.chance(0.25)).filter(Boolean).length;

    expect(hits).toBeGreaterThan(850);
    expect(hits).toBeLessThan(1150);
  });

  it('picks every item of a list eventually and only its items', () => {
    const random = createRandom(5);
    const seen = new Set(Array.from({ length: 200 }, () => random.pick(['a', 'b', 'c'] as const)));

    expect(seen).toEqual(new Set(['a', 'b', 'c']));
  });

  it('weights its choices and never picks one of weight zero', () => {
    const random = createRandom(6);
    const picked = Array.from({ length: 3000 }, () =>
      random.weighted([
        ['heavy', 9],
        ['light', 1],
        ['never', 0],
      ]),
    );

    expect(picked).not.toContain('never');
    expect(picked.filter((item) => item === 'heavy').length).toBeGreaterThan(2500);
    expect(picked).toContain('light');
  });
});
