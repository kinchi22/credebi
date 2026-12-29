import { describe, expect, it } from 'vitest';
import { assistantStateSchema } from './assistant';

describe('assistantStateSchema', () => {
  it('accepts each state the Assistant page can be in', () => {
    expect(['conversation', 'no_access', 'unavailable'].map((state) => assistantStateSchema.parse(state))).toEqual([
      'conversation',
      'no_access',
      'unavailable',
    ]);
  });

  it('refuses any other state', () => {
    expect(assistantStateSchema.safeParse('open').success).toBe(false);
  });
});
