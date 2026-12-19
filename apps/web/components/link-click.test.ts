import { describe, expect, it } from 'vitest';
import { leavesTo } from './link-click';

describe('leavesTo', () => {
  const current = 'https://app.example/entries';

  it('is false for the page being shown', () => {
    expect(leavesTo('/entries', current)).toBe(false);
  });

  it('is true for another path', () => {
    expect(leavesTo('/settings', current)).toBe(true);
  });

  it('is true for the same path with another query', () => {
    expect(leavesTo('/entries?account=1', current)).toBe(true);
  });

  it('is true for another origin with the same path', () => {
    expect(leavesTo('https://other.example/entries', current)).toBe(true);
  });
});
